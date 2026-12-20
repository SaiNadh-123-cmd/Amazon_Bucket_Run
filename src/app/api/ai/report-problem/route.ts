import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import {
  createNotification,
  createTask,
  listFleet,
  listReliefRequests,
  listTasks,
  updateVehicle,
} from "@/lib/data";
import { analyzeProblemReport, generateReroutePlan } from "@/lib/services/gemini";
import { getGeoapifyRouteData } from "@/lib/services/maps";
import { getWinterWeatherAdvisory } from "@/lib/services/weather";
import type { ProblemActionLog, ProblemReportResponse } from "@/types/domain";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const message = String(body.message || "").trim();
    const history = Array.isArray(body.history) ? body.history : [];

    if (!message) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const [requests, tasks, fleet, weather] = await Promise.all([
      listReliefRequests(session.companyId),
      listTasks(session.companyId),
      listFleet(session.companyId),
      getWinterWeatherAdvisory("Snoqualmie Pass, WA"),
    ]);

    const activeRequests = requests.filter((o) => o.status !== "delivered");
    const activeOrder =
      activeRequests.find((o) => o.assigned_driver_id === session.id) ??
      activeRequests[0] ??
      null;

    const contextSummary = `${activeRequests.length} active request(s), ${
      tasks.filter((t) => t.status !== "Completed").length
    } open task(s), ${fleet.length} fleet vehicle(s), weather ${weather.temperatureC}°C (${weather.roadRisk} risk).`;

    const analysis = await analyzeProblemReport({
      message,
      history,
      role: session.role,
      workerType: session.workerType,
      companyName: session.companyName,
      contextSummary,
    });

    const actions: ProblemActionLog[] = [];
    let reroutePlan = null;

    if (analysis.intent === "route_blocked") {
      const targetOrder = activeOrder ?? {
        id: "hub-corridor",
        delivery_address: "410 Alpine Ridge Rd, North Bend, WA",
        lat: 47.4957,
        lng: -121.7868,
      };

      const [plan, altRoute] = await Promise.all([
        generateReroutePlan({
          orderId: targetOrder.id,
          destination: targetOrder.delivery_address,
          weather,
          companyName: session.companyName,
        }),
        getGeoapifyRouteData({
          destLat: targetOrder.lat,
          destLng: targetOrder.lng,
          destLabel: targetOrder.delivery_address,
          viaWaypoint: { lat: 47.5295, lng: -121.925 },
        }),
      ]);

      if (altRoute.routeLine.length >= 2) {
        const stride = Math.max(1, Math.floor(altRoute.routeLine.length / 28));
        plan.waypoints = altRoute.routeLine
          .filter((_, idx) => idx % stride === 0)
          .map(([lat, lng], idx) => ({ label: `Alt-${idx + 1}`, lat, lng }));
        if (altRoute.durationMin) plan.etaMinutesNew = altRoute.durationMin;
      }

      reroutePlan = plan;
      actions.push({
        id: `act-route-${Date.now()}`,
        label: `Rerouted via ${plan.recommendedRoute}`,
        detail: `Alternate Geoapify route computed (${
          altRoute.distanceKm ?? "—"
        } km, ETA ${plan.etaMinutesNew} mins, -${plan.riskReductionPct}% risk).`,
        status: "applied",
      });

      await Promise.all([
        createNotification({
          companyId: session.companyId,
          targetRole: "volunteer_donor",
          title: `Route Hazard Reported (${session.fullName})`,
          message: `${analysis.summary} → Alternate route applied via ${plan.recommendedRoute}.`,
          severity: "warning",
        }),
        createNotification({
          companyId: session.companyId,
          targetRole: "shelter_recipient",
          title: "Relief Corridor Adjusted for Winter Safety",
          message: `Your inbound relief bundle was rerouted via ${plan.recommendedRoute}. Updated ETA: ${plan.etaMinutesNew} mins.`,
          severity: "info",
        }),
      ]);

      actions.push({
        id: `act-notif-${Date.now()}`,
        label: "Volunteer Hub & Shelter notified",
        detail: "Scoped alerts pushed to Notification Bell center.",
        status: "notified",
      });
    } else if (analysis.intent === "vehicle_repair") {
      const targetVehicle =
        fleet.find((v) => v.driver_id === session.id) ??
        fleet.find((v) => v.status === "Active") ??
        fleet[0];

      if (targetVehicle) {
        await updateVehicle({
          id: targetVehicle.id,
          companyId: session.companyId,
          status: "In Maintenance",
          repairNote: analysis.summary,
        });
        actions.push({
          id: `act-veh-${Date.now()}`,
          label: `${targetVehicle.vehicle_code} flagged In Maintenance`,
          detail: "Vehicle status updated in fleet telemetry.",
          status: "applied",
        });
      }

      const task = await createTask({
        companyId: session.companyId,
        assignedWorkerId: null,
        workerType: "maintainer",
        title: `Repair Ticket: ${analysis.title}`,
        description: `${analysis.summary} (Reported by ${session.fullName})`,
        priority: analysis.severity === "critical" ? "Critical" : "High",
        status: "Open",
      });

      actions.push({
        id: `act-tsk-${Date.now()}`,
        label: `Maintenance ticket #${task.id.slice(0, 8)} created`,
        detail: `Queued for Maintainer team (${task.priority} priority).`,
        status: "created",
      });

      await createNotification({
        companyId: session.companyId,
        targetRole: "volunteer_donor",
        title: `Fleet Repair Escalation: ${targetVehicle?.vehicle_code || "Fleet"}`,
        message: `${analysis.summary} — Ticket #${task.id.slice(0, 8)} opened.`,
        severity: "critical",
      });

      actions.push({
        id: `act-sup-${Date.now()}`,
        label: "Volunteer Hub & Fleet Techs notified",
        detail: "Critical maintenance alert dispatched.",
        status: "notified",
      });
    } else if (analysis.intent === "general_escalation") {
      await createNotification({
        companyId: session.companyId,
        targetRole: "volunteer_donor",
        title: analysis.title,
        message: `${analysis.summary} (Reported by ${session.fullName} • ${session.role})`,
        severity: analysis.severity,
      });

      actions.push({
        id: `act-esc-${Date.now()}`,
        label: "Incident logged & Hub notified",
        detail: "Alert pushed to organization Notification Bell.",
        status: "notified",
      });
    }

    const response: ProblemReportResponse = {
      intent: analysis.intent,
      reply: analysis.reply,
      actions,
      reroutePlan,
      isDemoMode: analysis.isDemoMode,
    };

    return NextResponse.json(response);
  } catch (err) {
    console.error("Problem report error:", err);
    return NextResponse.json(
      { error: "Unable to process problem report right now." },
      { status: 500 }
    );
  }
}

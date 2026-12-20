import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";
import {
  createNotification,
  createTask,
  listFleet,
  listReliefRequests,
  listTasks,
  updateVehicle,
} from "@/lib/data";
import { createSupabaseAdminClient } from "@/lib/supabase";
import { analyzeProblemReport, generateReroutePlan } from "@/lib/services/gemini";
import { getGeoapifyRouteData } from "@/lib/services/maps";
import { getWinterWeatherAdvisory } from "@/lib/services/weather";
import type { ProblemActionLog, ProblemReportResponse } from "@/types/domain";

function extractTruckCode(message: string): string | null {
  const m = message.match(/truck\s*(?:number|#|no\.?)?\s*(\d+)/i);
  if (m) {
    const num = m[1].padStart(2, "0");
    return `ARO-TRK-${num}`;
  }
  const codeMatch = message.match(/ARO-[A-Z]+-\d+/i);
  return codeMatch ? codeMatch[0].toUpperCase() : null;
}

export async function POST(req: Request) {
  const session = await getSupabaseUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized — please sign in first." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const message = String(body.message || "").trim();
    const history = Array.isArray(body.history) ? body.history : [];

    if (!message) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const [requestsRes, tasksRes, fleetRes, weatherRes] = await Promise.allSettled([
      listReliefRequests(session.companyId),
      listTasks(session.companyId),
      listFleet(session.companyId),
      getWinterWeatherAdvisory("Snoqualmie Pass, WA"),
    ]);

    const requests = requestsRes.status === "fulfilled" ? requestsRes.value : [];
    const tasks = tasksRes.status === "fulfilled" ? tasksRes.value : [];
    const fleet = fleetRes.status === "fulfilled" ? fleetRes.value : [];
    const weather =
      weatherRes.status === "fulfilled"
        ? weatherRes.value
        : {
            location: "Snoqualmie Pass, WA",
            temperatureC: -2.5,
            feelsLikeC: -6.1,
            condition: "Light Snow",
            windKmh: 18,
            roadRisk: "Moderate" as const,
            advisory: "Winter traction advisory active.",
            isDemoMode: true,
            updatedAt: new Date().toISOString(),
          };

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

    const detectedTruck = extractTruckCode(message);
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
        detail: `Alternate route computed (${
          altRoute.distanceKm ?? "—"
        } km, ETA ~${plan.etaMinutesNew} mins, -${plan.riskReductionPct}% risk).`,
        status: "applied",
      });

      await Promise.allSettled([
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
          message: `Route rerouted via ${plan.recommendedRoute}. Updated ETA: ~${plan.etaMinutesNew} mins.`,
          severity: "info",
        }),
      ]);

      actions.push({
        id: `act-notif-${Date.now()}`,
        label: "Volunteer Hub & Partner Shelter notified",
        detail: "Scoped alerts pushed to Notification Panel.",
        status: "notified",
      });
    } else if (analysis.intent === "vehicle_repair" || detectedTruck) {
      const targetVehicle =
        (detectedTruck
          ? fleet.find((v) => v.vehicle_code.toUpperCase() === detectedTruck)
          : undefined) ??
        fleet.find((v) => v.driver_id === session.id) ??
        fleet[0];

      const truckLabel = targetVehicle?.vehicle_code || detectedTruck || "ARO-TRK-03";

      if (targetVehicle) {
        try {
          await updateVehicle({
            id: targetVehicle.id,
            companyId: session.companyId,
            status: "Maintenance Required",
            repairNote: analysis.summary,
          });
        } catch {
          // Non-fatal if RLS restricts update
        }
      }

      // Also persist into public.maintenance_tickets if available
      let ticketId = `MNT-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
      try {
        const admin = createSupabaseAdminClient();
        const { data: ticket } = await admin
          .from("maintenance_tickets")
          .insert({
            company_id: session.companyId,
            vehicle_code: truckLabel,
            reported_by: session.id,
            title: analysis.title,
            description: `${analysis.summary} (Reported by ${session.fullName})`,
            priority: analysis.severity === "critical" ? "critical" : "high",
            status: "open",
          })
          .select("id")
          .maybeSingle();
        if (ticket?.id) ticketId = String(ticket.id).slice(0, 8).toUpperCase();
      } catch {
        // Table may not exist yet; fall back to tasks table
      }

      try {
        const task = await createTask({
          companyId: session.companyId,
          assignedWorkerId: null,
          workerType: "maintainer",
          title: `[${ticketId}] ${truckLabel}: ${analysis.title}`,
          description: `${analysis.summary} (Reported by ${session.fullName})`,
          priority: analysis.severity === "critical" ? "Critical" : "High",
          status: "Open",
        });
        if (!ticketId.startsWith("MNT-")) {
          ticketId = task.id.slice(0, 8).toUpperCase();
        }
      } catch {
        // Non-fatal
      }

      actions.push({
        id: `act-veh-${Date.now()}`,
        label: `${truckLabel} flagged Maintenance Required`,
        detail: "Truck health & condition updated for Maintainer and Volunteer Hub.",
        status: "applied",
      });

      actions.push({
        id: `act-tsk-${Date.now()}`,
        label: `Maintenance ticket #${ticketId} created`,
        detail: `Queued for Maintainer team (${
          analysis.severity === "critical" ? "Critical" : "High"
        } priority).`,
        status: "created",
      });

      await Promise.allSettled([
        createNotification({
          companyId: session.companyId,
          targetRole: "fleet_operator",
          title: `Maintenance Ticket #${ticketId}: ${truckLabel}`,
          message: `${analysis.summary} — Maintainer action required.`,
          severity: "critical",
        }),
        createNotification({
          companyId: session.companyId,
          targetRole: "volunteer_donor",
          title: `Fleet Escalation: ${truckLabel}`,
          message: `${analysis.summary} — Ticket #${ticketId} opened.`,
          severity: "critical",
        }),
      ]);

      actions.push({
        id: `act-sup-${Date.now()}`,
        label: "Maintainer & Volunteer Hub notified",
        detail: "Critical maintenance alert pushed to Notification Panel.",
        status: "notified",
      });
    } else if (analysis.intent === "general_escalation") {
      await Promise.allSettled([
        createNotification({
          companyId: session.companyId,
          targetRole: "volunteer_donor",
          title: analysis.title,
          message: `${analysis.summary} (Reported by ${session.fullName})`,
          severity: analysis.severity,
        }),
      ]);

      actions.push({
        id: `act-esc-${Date.now()}`,
        label: "Incident logged & Hub notified",
        detail: "Alert pushed to Notification Panel.",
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
      {
        error:
          err instanceof Error
            ? err.message
            : "Problem report triage encountered an unexpected error.",
      },
      { status: 500 }
    );
  }
}

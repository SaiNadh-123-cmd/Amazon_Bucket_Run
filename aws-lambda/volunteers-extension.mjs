/**
 * AWS Lambda Extension for AWS Blanket Run (Amazon DynamoDB)
 * ---------------------------------------------------------
 * Drop these route handlers into your existing API Gateway + Lambda function
 * (https://4ggflvskog.execute-api.ap-south-1.amazonaws.com) using the SAME
 * DynamoDB table and IAM role already powering /places and /bundles.
 *
 * Key Schema (Single-Table Design):
 *   Volunteers:        PK = "VOLUNTEER",        SK = "EMAIL#<lowercase_email>"
 *   Volunteer Actions: PK = "VOLUNTEER_ACTION", SK = "TS#<ISO_TIMESTAMP>#<id>"
 */
import crypto from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";

const TABLE = process.env.TABLE_NAME || process.env.DYNAMODB_TABLE || "BlanketRunTable";
const ORG_CODE = "988573";
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, passwordHash: hash };
}

function verifyPassword(password, salt, expectedHash) {
  const computed = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, "hex");
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

function stripSecrets(item) {
  if (!item) return null;
  const { passwordHash, salt, PK, SK, ...rest } = item;
  return rest;
}

export async function ensureDefaultVolunteers() {
  const defaults = [
    {
      volunteerId: "vol-riya-sharma",
      fullName: "Riya Sharma",
      email: "riya.sharma@amazonrelief.org",
      password: process.env.VOLUNTEER_1_PASSWORD || "Volunteer1@2026",
    },
    {
      volunteerId: "vol-aman-sharma",
      fullName: "Aman Sharma",
      email: "aman.sharma@amazonrelief.org",
      password: process.env.VOLUNTEER_2_PASSWORD || "Volunteer2@2026",
    },
  ];
  const now = new Date().toISOString();
  for (const d of defaults) {
    const { salt, passwordHash } = hashPassword(d.password);
    try {
      await ddb.send(
        new PutCommand({
          TableName: TABLE,
          Item: {
            PK: "VOLUNTEER",
            SK: `EMAIL#${d.email}`,
            volunteerId: d.volunteerId,
            fullName: d.fullName,
            email: d.email,
            passwordHash,
            salt,
            role: "volunteer",
            orgCode: ORG_CODE,
            isActive: true,
            createdAt: now,
            lastActiveAt: now,
          },
          ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)",
        })
      );
    } catch (err) {
      if (err?.name !== "ConditionalCheckFailedException") throw err;
    }
  }
}

export async function handleVolunteerRoute(method, path, body = {}) {
  const json = (statusCode, payload) => ({
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
      "Access-Control-Allow-Headers": "content-type",
    },
    body: JSON.stringify(payload),
  });

  // GET /volunteers
  if (method === "GET" && path === "/volunteers") {
    await ensureDefaultVolunteers();
    const res = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "PK = :pk",
        ExpressionAttributeValues: { ":pk": "VOLUNTEER" },
      })
    );
    const volunteers = (res.Items || []).filter((v) => v.isActive !== false).map(stripSecrets);
    return json(200, { volunteers });
  }

  // POST /volunteers/register
  if (method === "POST" && path === "/volunteers/register") {
    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const orgCode = String(body.orgCode || "").trim();

    if (orgCode !== ORG_CODE) return json(400, { error: `Invalid org code. Expected ${ORG_CODE}.` });
    if (fullName.length < 2) return json(400, { error: "Full name is required." });
    if (!email.includes("@")) return json(400, { error: "Valid email is required." });
    if (password.length < 6) return json(400, { error: "Password must be at least 6 characters." });

    const { salt, passwordHash } = hashPassword(password);
    const now = new Date().toISOString();
    const item = {
      PK: "VOLUNTEER",
      SK: `EMAIL#${email}`,
      volunteerId: `vol-${crypto.randomUUID()}`,
      fullName,
      email,
      passwordHash,
      salt,
      role: "volunteer",
      orgCode,
      isActive: true,
      createdAt: now,
      lastActiveAt: now,
    };

    try {
      await ddb.send(
        new PutCommand({
          TableName: TABLE,
          Item: item,
          ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)",
        })
      );
      return json(201, { volunteer: stripSecrets(item) });
    } catch (err) {
      if (err?.name === "ConditionalCheckFailedException") {
        return json(409, { error: "Email already registered." });
      }
      throw err;
    }
  }

  // POST /volunteers/login
  if (method === "POST" && path === "/volunteers/login") {
    await ensureDefaultVolunteers();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const res = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: "VOLUNTEER", SK: `EMAIL#${email}` },
      })
    );
    const item = res.Item;
    if (!item || !verifyPassword(password, item.salt, item.passwordHash)) {
      return json(401, { error: "Invalid email or password." });
    }
    const now = new Date().toISOString();
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: "VOLUNTEER", SK: `EMAIL#${email}` },
        UpdateExpression: "SET lastActiveAt = :ts",
        ExpressionAttributeValues: { ":ts": now },
      })
    );
    return json(200, { volunteer: stripSecrets({ ...item, lastActiveAt: now }) });
  }

  // GET /actions
  if (method === "GET" && path === "/actions") {
    const res = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "PK = :pk",
        ExpressionAttributeValues: { ":pk": "VOLUNTEER_ACTION" },
        ScanIndexForward: false,
        Limit: 100,
      })
    );
    const actions = (res.Items || []).map(({ PK, SK, ...rest }) => rest);
    return json(200, { actions });
  }

  // POST /actions
  if (method === "POST" && path === "/actions") {
    const id = String(body.id || crypto.randomUUID());
    const createdAt = String(body.createdAt || new Date().toISOString());
    const item = {
      PK: "VOLUNTEER_ACTION",
      SK: `TS#${createdAt}#${id}`,
      id,
      actorName: String(body.actorName || "Volunteer"),
      actorEmail: String(body.actorEmail || ""),
      actionType: String(body.actionType || "action"),
      title: String(body.title || "Volunteer Action"),
      details: String(body.details || ""),
      location: body.location ? String(body.location) : undefined,
      createdAt,
    };
    await ddb.send(new PutCommand({ TableName: TABLE, Item: item }));
    const { PK, SK, ...rest } = item;
    return json(201, { action: rest });
  }

  return null; // Not handled here — continue to existing /places & /bundles router
}

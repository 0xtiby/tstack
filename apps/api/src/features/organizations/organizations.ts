/// <reference types="node" />
import type { D1Database } from "@cloudflare/workers-types";
import { AsyncLocalStorage } from "node:async_hooks";
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { organization } from "better-auth/plugins/organization";
import type { DBAdapter } from "better-auth";
import { en } from "../../i18n/en.ts";

const dispatch = new AsyncLocalStorage<
  Parameters<typeof getSessionFromCtx>[0]
>();

export const organizationsPlugin = (collaborationEnabled: boolean) => {
  const plugin = organization({
    disableOrganizationDeletion: true,
    schema: {
      organization: {
        additionalFields: {
          ownerUserId: { type: "string", required: false, input: false },
        },
      },
    },
  });
  const create = plugin.endpoints.createOrganization;
  const update = plugin.endpoints.updateOrganization;
  return {
    ...plugin,
    endpoints: {
      ...plugin.endpoints,
      organizationConfiguration: createAuthEndpoint(
        "/organization/configuration",
        {
          method: "GET",
          metadata: {
            openapi: {
              description: en.organizations.configuration,
              responses: {
                "200": {
                  description: en.organizations.configurationSuccess,
                  content: {
                    "application/json": {
                      schema: {
                        type: "object",
                        required: ["collaborationEnabled"],
                        properties: {
                          collaborationEnabled: { type: "boolean" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        async (ctx) => ctx.json({ collaborationEnabled }),
      ),
      createOrganization: Object.assign(
        (ctx: Parameters<typeof create>[0]) =>
          dispatch.run(ctx as Parameters<typeof getSessionFromCtx>[0], () =>
            create(ctx),
          ),
        create,
      ),
      updateOrganization: Object.assign(
        (ctx: Parameters<typeof update>[0]) =>
          dispatch.run(ctx as Parameters<typeof getSessionFromCtx>[0], () =>
            update(ctx),
          ),
        update,
      ),
    },
    hooks: {
      after: [
        {
          matcher: (ctx: { path?: string }) =>
            ctx.path === "/organization/list",
          handler: createAuthMiddleware(async (ctx) => {
            if (!collaborationEnabled && Array.isArray(ctx.context.returned)) {
              const id = `personal:${ctx.context.session!.user.id}`;
              ctx.context.returned = ctx.context.returned.filter(
                (org: { id: string }) => org.id === id,
              );
            }
          }),
        },
      ],
    },
  };
};

export async function organizationsBefore(
  ctx: Parameters<typeof getSessionFromCtx>[0],
  collaborationEnabled: boolean,
) {
  const session = await getSessionFromCtx(ctx);
  if (!session) throw new APIError("UNAUTHORIZED");
  if (!session.user.emailVerified) throw new APIError("FORBIDDEN");
  // BIT-33/34/35 open their native endpoints only with their own invariants.
  if (
    ![
      "/organization/list",
      "/organization/configuration",
      "/organization/create",
      "/organization/update",
      "/organization/get-organization",
      "/organization/get-full-organization",
      "/organization/set-active",
    ].includes(ctx.path!)
  ) {
    throw new APIError("FORBIDDEN");
  }
  if (
    ["/organization/update", "/organization/set-active"].includes(ctx.path!) &&
    typeof ctx.body?.organizationId !== "string" &&
    !(
      ctx.path === "/organization/set-active" &&
      ctx.body?.organizationId === null
    )
  ) {
    throw new APIError("BAD_REQUEST");
  }
  if (
    [
      "/organization/get-organization",
      "/organization/get-full-organization",
    ].includes(ctx.path!) &&
    (typeof ctx.query?.organizationId !== "string" ||
      ctx.query.organizationSlug !== undefined)
  ) {
    throw new APIError("BAD_REQUEST");
  }
  if (
    !collaborationEnabled &&
    (["/organization/create", "/organization/set-active"].includes(ctx.path!) ||
      (ctx.body?.organizationId !== undefined &&
        ctx.body.organizationId !== `personal:${session.user.id}`) ||
      (ctx.query?.organizationId !== undefined &&
        ctx.query.organizationId !== `personal:${session.user.id}`))
  )
    throw new APIError("FORBIDDEN");
  if (
    ctx.path === "/organization/update" ||
    ctx.path === "/organization/create"
  ) {
    const data =
      ctx.path === "/organization/update" ? ctx.body?.data : ctx.body;
    if (
      !data ||
      (ctx.path === "/organization/update" &&
        Object.keys(data).some((key) => key !== "name")) ||
      typeof data.name !== "string" ||
      !data.name.trim() ||
      data.name.trim().length > 100
    ) {
      throw new APIError("BAD_REQUEST");
    }
    data.name = data.name.trim();
  }
}

// Decorate the source adapter: HTTP's runWithAdapter ignores a hook's fallback.
// The WeakMap correlates native createMember with this dispatch's INSERT only;
// database triggers, not this request-local bookkeeping, enforce atomicity.
export function organizationsAdapter(
  adapter: DBAdapter,
  db: D1Database,
): DBAdapter {
  const created = new WeakMap<object, string>();
  return {
    ...adapter,
    create: async <T extends Record<string, unknown>, R = T>(
      input: Parameters<DBAdapter["create"]>[0],
    ): Promise<R> => {
      if (input.model !== "organization" && input.model !== "member")
        return adapter.create(input);
      const ctx = dispatch.getStore();
      if (!ctx) return adapter.create(input);
      const session = ctx.context.session;
      if (!session) throw new APIError("UNAUTHORIZED");
      if (
        ctx.path === "/organization/create" &&
        input.model === "organization"
      ) {
        const id = crypto.randomUUID();
        const row = await db
          .prepare(
            `
          INSERT INTO organization(id, name, slug, logo, metadata, created_at, owner_user_id)
          SELECT ?, ?, ?, ?, ?, ?, user.id FROM user JOIN session ON session.user_id = user.id
          WHERE session.token = ? AND session.expires_at > ? AND user.email_verified = 1
          RETURNING id
        `,
          )
          .bind(
            id,
            input.data.name,
            input.data.slug,
            input.data.logo ?? null,
            input.data.metadata ?? null,
            Date.now(),
            session.session.token,
            Date.now(),
          )
          .first();
        if (!row) throw new APIError("FORBIDDEN");
        created.set(ctx, id);
        return adapter.findOne({
          model: "organization",
          where: [{ field: "id", value: id }],
        }) as Promise<R>;
      }
      if (
        ctx.path === "/organization/create" &&
        input.model === "member" &&
        created.get(ctx) &&
        input.data.organizationId === created.get(ctx) &&
        input.data.userId === session.user.id &&
        input.data.role === "owner"
      ) {
        // Only the native createMember immediately following this INSERT may
        // reuse the trigger-created membership. Other creates remain inserts.
        const id = created.get(ctx)!;
        created.delete(ctx);
        return adapter.findOne({
          model: "member",
          where: [
            { field: "organizationId", value: id },
            { field: "userId", value: session.user.id },
          ],
        }) as Promise<R>;
      }
      return adapter.create(input);
    },
    update: async <T>(
      input: Parameters<DBAdapter["update"]>[0],
    ): Promise<T | null> => {
      const ctx = dispatch.getStore();
      if (
        input.model !== "organization" ||
        ctx?.path !== "/organization/update"
      )
        return adapter.update(input);
      const session = ctx.context.session;
      if (!session) throw new APIError("UNAUTHORIZED");
      const id = ctx.body.organizationId;
      const row = await db
        .prepare(
          `
        UPDATE organization SET name = ? WHERE id = ? AND EXISTS (
          SELECT 1 FROM member m JOIN session s ON s.user_id = m.user_id
          JOIN user u ON u.id = m.user_id
          WHERE m.organization_id = organization.id AND m.user_id = ?
          AND m.role IN ('owner', 'admin') AND s.token = ? AND s.expires_at > ? AND u.email_verified = 1
        ) RETURNING id
      `,
        )
        .bind(
          input.update.name,
          id,
          session.user.id,
          session.session.token,
          Date.now(),
        )
        .first();
      if (!row) throw new APIError("FORBIDDEN");
      return adapter.findOne<T>({
        model: "organization",
        where: [{ field: "id", value: id }],
      });
    },
  };
}

import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";

import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  Input,
  Select,
} from "@/components/ui";
import { loadUsers, userQuery } from "@/lib/admin";
import { VERIFICATION_LABELS } from "@/lib/verification";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = userQuery(await searchParams);
  const page = await loadUsers(query);
  const { cursor, ...filters } = query;
  const filtered = Object.keys(filters).length > 0;
  return (
    <section className="space-y-4 py-6" aria-labelledby="users-heading">
      <h1 id="users-heading" className="font-display text-3xl font-bold">
        Users
      </h1>
      <Form
        action="/admin/users"
        role="search"
        className="flex flex-wrap items-center gap-2"
      >
        <Input
          type="search"
          name="q"
          aria-label="Name or organization"
          placeholder="Name or organization"
          maxLength={100}
          defaultValue={query.q}
          className="sm:w-64"
        />
        <Select
          name="type"
          aria-label="Account type"
          defaultValue={query.type ?? ""}
          className="flex-1 sm:w-40 sm:flex-none"
        >
          <option value="">All types</option>
          <option value="attendee">Attendees</option>
          <option value="organizer">Organizers</option>
        </Select>
        <Select
          name="status"
          aria-label="Status"
          defaultValue={query.status ?? ""}
          className="flex-1 sm:w-40 sm:flex-none"
        >
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="awaiting_verification">
            Waiting for verification
          </option>
        </Select>
        <Button type="submit">Search</Button>
      </Form>

      {!page ? (
        <Alert>Users could not be loaded. Try again.</Alert>
      ) : page.items.length === 0 ? (
        <EmptyState
          title={filtered ? "No one matches" : "No users on this page"}
          action={
            <ButtonLink href="/admin/users" variant="secondary">
              Show everyone
            </ButtonLink>
          }
        >
          {filtered && "Try part of a name, or change the filters."}
        </EmptyState>
      ) : (
        <ul className="border-t border-line">
          {page.items.map((user) => (
            <li key={user.id} className="border-b border-line">
              <Link
                href={`/admin/users/${user.id}`}
                className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-3 hover:bg-line/30"
              >
                <span className="min-w-0 flex-1 basis-40 break-words">
                  <span className="font-semibold">{user.full_name}</span>
                  <span className="block text-sm text-muted">
                    {user.organization ?? "Attendee"}
                  </span>
                </span>
                {user.open_reports > 0 && (
                  <Badge>
                    {user.open_reports} open{" "}
                    {user.open_reports === 1 ? "report" : "reports"}
                  </Badge>
                )}
                {user.verification && (
                  <Badge>{VERIFICATION_LABELS[user.verification]}</Badge>
                )}
                {user.type === "organizer" && <Badge>Organizer</Badge>}
                {user.status === "suspended" && (
                  <Badge tone="danger">Suspended</Badge>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <nav aria-label="User pages" className="flex flex-wrap gap-3">
        {cursor && (
          <ButtonLink
            href={{ pathname: "/admin/users", query: filters }}
            variant="secondary"
          >
            Newest
          </ButtonLink>
        )}
        {page?.next_cursor && (
          <ButtonLink
            href={{
              pathname: "/admin/users",
              query: { ...filters, cursor: page.next_cursor },
            }}
            variant="secondary"
          >
            Next page
          </ButtonLink>
        )}
      </nav>
    </section>
  );
}

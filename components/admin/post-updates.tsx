"use client";

import { useState, useTransition } from "react";

import {
  postUpdate,
  removeUpdate,
} from "@/app/admin/(workspace)/updates/actions";
import {
  Alert,
  Button,
  Card,
  Dialog,
  Field,
  Input,
  Select,
  Textarea,
  useToast,
} from "@/components/ui";
import { UpdateList } from "@/components/updates/update-list";
import type { Schemas } from "@/lib/api/client";

type Update = Schemas["PlatformUpdate"];

const AUDIENCES: Record<Update["audience"], string> = {
  everyone: "Everyone",
  attendees: "Attendees only",
  organizers: "Organizers only",
};
const EMPTY = { title: "", body: "", audience: "everyone" as const };

// Where an administrator writes updates, and removes them again.
export function PostUpdates({ updates }: { updates: Update[] | undefined }) {
  const toast = useToast();
  const [saving, startSaving] = useTransition();
  const [failure, setFailure] = useState<string>();
  const [draft, setDraft] =
    useState<Pick<Update, "title" | "body" | "audience">>(EMPTY);
  const [removing, setRemoving] = useState<Update>();

  function run(
    send: () => Promise<string | undefined>,
    done: string,
    after?: () => void,
  ) {
    startSaving(async () => {
      const text = await send().catch(() => "That wasn't saved. Try again.");
      setFailure(text);
      if (text) return;
      after?.();
      toast(done);
    });
  }

  return (
    <>
      <Card>
        <h2 className="text-base font-semibold">Post an update</h2>
        <p className="mt-1 text-sm text-muted">
          Everyone it is for gets a notification at once, and can read it again
          on their Updates page.
        </p>
        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            run(
              () => postUpdate(draft),
              "Your update is posted.",
              () => setDraft(EMPTY),
            );
          }}
        >
          <Field label="Title">
            {(props) => (
              <Input
                {...props}
                maxLength={100}
                value={draft.title}
                onChange={(event) =>
                  setDraft({ ...draft, title: event.target.value })
                }
              />
            )}
          </Field>
          <Field
            label="Update"
            hint={`${draft.body.length} of 2,000 characters`}
          >
            {(props) => (
              <Textarea
                {...props}
                maxLength={2000}
                value={draft.body}
                onChange={(event) =>
                  setDraft({ ...draft, body: event.target.value })
                }
              />
            )}
          </Field>
          <Field label="Who is it for?">
            {(props) => (
              <Select
                {...props}
                value={draft.audience}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    audience: event.target.value as Update["audience"],
                  })
                }
              >
                {Object.entries(AUDIENCES).map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Button
            type="submit"
            disabled={saving || !draft.title.trim() || !draft.body.trim()}
          >
            Post and notify
          </Button>
        </form>
        {failure && (
          <div className="mt-4">
            <Alert>{failure}</Alert>
          </div>
        )}
      </Card>
      <UpdateList
        updates={updates}
        actions={(update) => (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="text-xs text-muted">
              {AUDIENCES[update.audience]}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => setRemoving(update)}
            >
              Remove
            </Button>
          </div>
        )}
      />
      <Dialog
        open={removing !== undefined}
        onClose={() => setRemoving(undefined)}
        title="Remove this update?"
        description={`"${removing?.title ?? ""}" and its notifications disappear for everyone. This can't be undone.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setRemoving(undefined)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const id = removing!.id;
                setRemoving(undefined);
                run(() => removeUpdate(id), "The update is removed.");
              }}
            >
              Remove
            </Button>
          </>
        }
      />
    </>
  );
}

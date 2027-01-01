"use client";

import { X } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";

import {
  saveSettings,
  type SettingsChange,
} from "@/app/admin/(workspace)/settings/actions";
import {
  Alert,
  Button,
  Card,
  Dialog,
  Field,
  Input,
  Switch,
  Textarea,
  useToast,
} from "@/components/ui";
import { MaintenanceCard } from "@/components/admin/maintenance-card";
import { EMAIL_KINDS } from "@/lib/activity-log";
import type { Schemas } from "@/lib/api/client";

type Email = Schemas["SwitchableEmail"];

const EMAILS: { heading: string; kinds: [Email, string][] }[] = [
  {
    heading: "To everyone",
    kinds: [["welcome", "After someone creates their account."]],
  },
  {
    heading: "To attendees",
    kinds: [
      [
        "registration",
        "When they join an event. Holds their entry pass if check-in is on.",
      ],
      ["entry_pass", "Their pass again, on the morning of the event."],
      ["attendee_summary", "Their own recap after the event."],
    ],
  },
  {
    heading: "To organizers",
    kinds: [
      ["event_created", "When they publish an event."],
      ["event_started", "When their event starts."],
      ["event_ending", "In the last two hours of their event."],
      ["end_reminder", "When it is time to end their event."],
      ["event_auto_ended", "When Trybe ends an event they left open."],
      ["organizer_summary", "The report after they end an event."],
    ],
  },
];

export function PlatformSettings({
  settings,
  now,
}: {
  settings: Schemas["PlatformSettings"];
  now: number;
}) {
  const toast = useToast();
  const [saving, startSaving] = useTransition();
  const [failure, setFailure] = useState<{ part: string; text: string }>();
  const [banner, setBanner] = useState(settings.banner ?? "");
  const [pausing, setPausing] = useState(false);
  const [categories, setCategories] = useState(settings.categories);
  const [category, setCategory] = useState("");

  // The page comes back with the saved settings, so the switches read them directly.
  function save(
    part: string,
    change: Omit<SettingsChange, "version">,
    done: string,
  ) {
    startSaving(async () => {
      const text = await saveSettings({
        ...change,
        version: settings.version,
      }).catch(() => "Your change wasn't saved. Try again.");
      setFailure(text ? { part, text } : undefined);
      if (!text) toast(done);
    });
  }
  const problem = (part: string) =>
    failure?.part === part && (
      <div className="mt-4">
        <Alert>{failure.text}</Alert>
      </div>
    );

  function addCategory(event: FormEvent) {
    event.preventDefault();
    const name = category.trim().replace(/\s+/g, " ");
    if (!name) return;
    if (!categories.some((item) => item.toLowerCase() === name.toLowerCase()))
      setCategories([...categories, name]);
    setCategory("");
  }

  return (
    <>
      <Card>
        <h2 className="text-base font-semibold">Banner</h2>
        <p className="mt-1 text-sm text-muted">
          A message at the top of every page, for everyone. People who are
          signed in see it at once, and visitors on the next page they load. It
          doesn&apos;t stop anyone using Trybe.
        </p>
        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save("banner", { banner }, "The banner is up.");
          }}
        >
          <Field label="Message" hint={`${banner.length} of 200 characters`}>
            {(props) => (
              <Textarea
                {...props}
                className="min-h-20"
                maxLength={200}
                value={banner}
                onChange={(event) => setBanner(event.target.value)}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              disabled={
                saving ||
                !banner.trim() ||
                banner.trim() === (settings.banner ?? "")
              }
            >
              Show banner
            </Button>
            {settings.banner && (
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => {
                  setBanner("");
                  save("banner", { banner: "" }, "The banner is down.");
                }}
              >
                Take down
              </Button>
            )}
          </div>
        </form>
        {problem("banner")}
      </Card>

      <MaintenanceCard maintenance={settings.maintenance} now={now} />

      <Card>
        <Switch
          label="New sign-ups"
          description="When off, nobody can create an attendee or organizer account. People who already have one, and invited teammates, are not affected."
          checked={settings.signups_open}
          disabled={saving}
          onChange={(open) =>
            open
              ? save("signups", { signups_open: true }, "Sign-ups are open.")
              : setPausing(true)
          }
        />
        {problem("signups")}
      </Card>

      <Card>
        <h2 className="text-base font-semibold">Event categories</h2>
        <p className="mt-1 text-sm text-muted">
          What organizers choose from, in this order. Events keep a category you
          remove.
        </p>
        <ul aria-label="Categories" className="mt-4 flex flex-wrap gap-2">
          {categories.map((item) => (
            <li
              key={item}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-paper py-1 pl-3 text-sm"
            >
              <span className="break-words">{item}</span>
              <Button
                variant="ghost"
                size="sm"
                className="!min-h-7 !rounded-full !px-2"
                aria-label={`Remove ${item}`}
                onClick={() =>
                  setCategories(categories.filter((other) => other !== item))
                }
              >
                <X size={14} aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
        <form className="mt-4 flex items-center gap-2" onSubmit={addCategory}>
          <Input
            aria-label="New category"
            placeholder="New category"
            maxLength={60}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          />
          <Button type="submit" variant="secondary" disabled={!category.trim()}>
            Add
          </Button>
        </form>
        {categories.join("\n") !== settings.categories.join("\n") && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              disabled={saving}
              onClick={() =>
                save("categories", { categories }, "Categories saved.")
              }
            >
              Save categories
            </Button>
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => setCategories(settings.categories)}
            >
              Undo changes
            </Button>
          </div>
        )}
        {problem("categories")}
      </Card>

      <Card>
        <h2 className="text-base font-semibold">Emails</h2>
        <p className="mt-1 text-sm text-muted">
          An email that is off is skipped, not sent later. Team invitations and
          event reports are always sent, because someone asked for them.
        </p>
        {EMAILS.map(({ heading, kinds }) => (
          <div key={heading} className="mt-5 space-y-4">
            <h3 className="text-sm text-muted">{heading}</h3>
            {kinds.map(([kind, description]) => (
              <Switch
                key={kind}
                label={EMAIL_KINDS[kind]}
                description={description}
                checked={!settings.emails_off.includes(kind)}
                disabled={saving}
                onChange={(on) =>
                  save(
                    "emails",
                    {
                      emails_off: on
                        ? settings.emails_off.filter((off) => off !== kind)
                        : [...settings.emails_off, kind],
                    },
                    `${EMAIL_KINDS[kind]} email is ${on ? "on" : "off"}.`,
                  )
                }
              />
            ))}
          </div>
        ))}
        {problem("emails")}
      </Card>

      <Dialog
        open={pausing}
        onClose={() => setPausing(false)}
        title="Pause new sign-ups?"
        description="Nobody can create an attendee or organizer account until you turn this back on. That includes people joining an event for the first time. Invited teammates can still join."
        actions={
          <>
            <Button variant="secondary" onClick={() => setPausing(false)}>
              Keep open
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setPausing(false);
                save(
                  "signups",
                  { signups_open: false },
                  "Sign-ups are paused.",
                );
              }}
            >
              Pause sign-ups
            </Button>
          </>
        }
      />
    </>
  );
}

"use client";

import { useAuth, useSignIn, useSignUp } from "@clerk/nextjs";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { signedInAs } from "@/lib/signed-in-as";

import { workspacePath, type AccountType } from "@/lib/account";
import {
  Alert,
  Button,
  Field,
  Input,
  VerificationCodeInput,
} from "@/components/ui";
import {
  isCompleteVerificationCode,
  verificationCodeSchema,
} from "@/lib/verification-code";
import { authenticationDestination, signInStep } from "@/lib/auth-flow";
import { withEventParam, withTeamParam } from "@/lib/routes";
import { newPasswordSchema } from "@/lib/password-policy";
import {
  assertAuthenticationSucceeded,
  AuthenticationActionError,
  authenticationErrorDetail,
  SIGN_IN_FAILED,
  signInFailure,
} from "@/lib/authentication-errors";
import { PasswordChecklist } from "./password-checklist";
import {
  authenticationCredentialsSchema,
  organizerSignupDetails,
} from "@/lib/organizer-signup";
import { TermsConsent } from "@/components/legal/legal-notice";
import { EmailConfirmation } from "./email-confirmation";

type Step =
  | "credentials"
  | "recovery"
  | "reset-code"
  | "new-password"
  | "verify-email"
  | "email"
  | "phone"
  | "totp";
// Clerk authenticates; the existing completion route binds the account type.
// An event in the query (web#7, web#8) is carried into the destination, so an
// attendee signing in from an event page returns to that event.
type AuthFormProps =
  | {
      type: AccountType;
      mode: "sign-in" | "sign-up";
      eventSlug?: string;
      inviteId?: string;
    }
  | { type: "admin"; mode: "sign-in"; eventSlug?: never; inviteId?: never };

export function AuthForm({
  type,
  mode,
  eventSlug,
  inviteId,
  introduction,
}: AuthFormProps & { introduction?: ReactNode }) {
  const workspaceRoute = workspacePath(type);
  const isOrganizerSignup =
    type === "organizer" && mode === "sign-up" && !inviteId;
  const credentialsSchema = authenticationCredentialsSchema(
    isOrganizerSignup,
    mode === "sign-up",
  );
  const passwordChecklistId = useId();
  const newPasswordChecklistId = useId();
  const { signIn, errors: signInErrors } = useSignIn();
  const { signUp, errors: signUpErrors } = useSignUp();
  const { isLoaded, signOut, getToken } = useAuth();
  const [authenticationLoadTimedOut, setAuthenticationLoadTimedOut] =
    useState(false);
  useEffect(() => {
    if (isLoaded) return;
    const timer = window.setTimeout(
      () => setAuthenticationLoadTimedOut(true),
      20000,
    );
    return () => window.clearTimeout(timer);
  }, [isLoaded]);
  const [authenticationStep, setAuthenticationStep] =
    useState<Step>("credentials");
  const isOrganizerEmailCheck =
    type === "organizer" && authenticationStep === "verify-email";
  const [isAuthenticationPending, setAuthenticationPending] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsError, setTermsError] = useState("");
  const refused = useSearchParams().has("refused");
  const [authenticationError, setAuthenticationError] = useState(
    refused ? SIGN_IN_FAILED : "",
  );
  const [verificationNotice, setVerificationNotice] = useState("");
  const [isPasswordVisible, setPasswordVisible] = useState(false);
  const credentialsForm = useForm<z.infer<typeof credentialsSchema>>({
    resolver: zodResolver(credentialsSchema),
    defaultValues: {
      email: "",
      password: "",
      organization: "",
      first_name: "",
      last_name: "",
      phone: "",
      confirm_password: "",
    },
  });
  const verificationFormElement = useRef<HTMLFormElement>(null);
  const verificationForm = useForm<z.infer<typeof verificationCodeSchema>>({
    resolver: zodResolver(verificationCodeSchema),
    defaultValues: { code: "" },
  });
  const passwordRecoveryForm = useForm<{ email: string }>({
    resolver: zodResolver(
      z.object({ email: z.email("Enter a valid email address.") }),
    ),
    defaultValues: { email: "" },
  });
  const newPasswordForm = useForm<{ password: string }>({
    resolver: zodResolver(z.object({ password: newPasswordSchema })),
    defaultValues: { password: "" },
  });
  const signupPassword = useWatch({
    control: credentialsForm.control,
    name: "password",
  });
  const resetPassword = useWatch({
    control: newPasswordForm.control,
    name: "password",
  });
  const verificationCode = useWatch({
    control: verificationForm.control,
    name: "code",
  });
  async function performAuthenticationAction(action: () => Promise<void>) {
    setAuthenticationPending(true);
    setAuthenticationError("");
    setVerificationNotice("");
    try {
      await action();
    } catch (caught) {
      const detail =
        caught instanceof AuthenticationActionError
          ? caught.detail
          : authenticationErrorDetail(caught);
      setAuthenticationError(
        caught instanceof Error && !("clerkError" in caught)
          ? caught.message
          : detail.message,
      );
      if (process.env.NODE_ENV === "development" && detail.code)
        console.warn("Authentication rejected:", detail.code);
    } finally {
      setAuthenticationPending(false);
    }
  }
  async function activateAuthenticatedSession(signingUp = false) {
    let destination = "";
    assertAuthenticationSucceeded(
      await (signingUp ? signUp : signIn).finalize({
        navigate: ({ session, decorateUrl }) => {
          destination = decorateUrl(
            authenticationDestination(
              workspaceRoute,
              signingUp,
              Boolean(session?.currentTask),
              eventSlug,
              inviteId,
            ),
          );
        },
      }),
    );
    // A sign-in that belongs to the other kind of Trybe account is refused with the same
    // answer as a wrong password, so this page never reveals what kind of account it is.
    if (
      !signingUp &&
      !(await signedInAs(type, () => getToken({ skipCache: true })))
    ) {
      // Signing out reloads the page and would lose the answer, so the address carries it.
      await signOut({
        redirectUrl: withTeamParam(
          withEventParam(`${workspaceRoute}/sign-in?refused=1`, eventSlug),
          inviteId,
        ),
      });
      throw new AuthenticationActionError({ message: SIGN_IN_FAILED });
    }
    if (destination) window.location.assign(destination);
  }
  async function continueSignIn() {
    const nextAuthenticationStep = signInStep(
      signIn.status,
      (signIn.supportedSecondFactors || []).map((factor) => factor.strategy),
    );
    if (nextAuthenticationStep === "complete") {
      await activateAuthenticatedSession();
      return;
    }
    setAuthenticationStep(nextAuthenticationStep);
    if (nextAuthenticationStep === "email")
      assertAuthenticationSucceeded(await signIn.mfa.sendEmailCode());
    if (nextAuthenticationStep === "phone")
      assertAuthenticationSucceeded(await signIn.mfa.sendPhoneCode());
  }
  async function resendVerificationCode() {
    assertAuthenticationSucceeded(
      await (authenticationStep === "verify-email"
        ? signUp.verifications.sendEmailCode()
        : authenticationStep === "reset-code"
          ? signIn.resetPasswordEmailCode.sendCode()
          : authenticationStep === "phone"
            ? signIn.mfa.sendPhoneCode()
            : signIn.mfa.sendEmailCode()),
    );
    setVerificationNotice("A new code has been sent. Check your messages.");
  }
  return (
    <div className="trybe-auth-form space-y-5">
      {!isOrganizerEmailCheck && introduction && <div>{introduction}</div>}
      {authenticationError && <Alert>{authenticationError}</Alert>}
      {verificationNotice && <Alert tone="success">{verificationNotice}</Alert>}
      {authenticationStep === "credentials" && (
        <form
          className="space-y-5"
          noValidate
          onSubmit={(event) => {
            if (mode === "sign-up" && !termsAccepted) {
              event.preventDefault();
              setTermsError(
                "Tick the box to agree to the Terms and Privacy Policy before creating your account.",
              );
              return;
            }
            return credentialsForm.handleSubmit((values) =>
              performAuthenticationAction(async () => {
                if (mode === "sign-up") {
                  assertAuthenticationSucceeded(
                    await signUp.password({
                      emailAddress: values.email,
                      password: values.password,
                      ...(isOrganizerSignup
                        ? {
                            unsafeMetadata: {
                              organizer_signup: organizerSignupDetails(values),
                            },
                          }
                        : {}),
                    }),
                  );
                  credentialsForm.resetField("password");
                  credentialsForm.resetField("confirm_password");
                  if (signUp.status === "complete") {
                    await activateAuthenticatedSession(true);
                    return;
                  }
                  if (!signUp.unverifiedFields.includes("email_address"))
                    throw new Error(
                      "Additional account information is required. Please contact support.",
                    );
                  setAuthenticationStep("verify-email");
                  assertAuthenticationSucceeded(
                    await signUp.verifications.sendEmailCode(),
                  );
                } else {
                  const attempt = await signIn.password({
                    emailAddress: values.email,
                    password: values.password,
                  });
                  if (attempt.error)
                    throw new AuthenticationActionError(
                      signInFailure(authenticationErrorDetail(attempt.error)),
                    );
                  credentialsForm.resetField("password");
                  await continueSignIn();
                }
              }),
            )(event);
          }}
        >
          {isOrganizerSignup && (
            <>
              <Field
                label="Registered business name"
                error={credentialsForm.formState.errors.organization?.message}
              >
                {(props) => (
                  <Input
                    {...props}
                    {...credentialsForm.register("organization")}
                    autoComplete="organization"
                    maxLength={160}
                    disabled={isAuthenticationPending}
                  />
                )}
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Contact first name"
                  error={credentialsForm.formState.errors.first_name?.message}
                >
                  {(props) => (
                    <Input
                      {...props}
                      {...credentialsForm.register("first_name")}
                      autoComplete="given-name"
                      maxLength={60}
                      disabled={isAuthenticationPending}
                    />
                  )}
                </Field>
                <Field
                  label="Contact last name"
                  error={credentialsForm.formState.errors.last_name?.message}
                >
                  {(props) => (
                    <Input
                      {...props}
                      {...credentialsForm.register("last_name")}
                      autoComplete="family-name"
                      maxLength={60}
                      disabled={isAuthenticationPending}
                    />
                  )}
                </Field>
              </div>
            </>
          )}
          <Field
            label="Email address"
            error={
              credentialsForm.formState.errors.email?.message ||
              (mode === "sign-up"
                ? signUpErrors.fields.emailAddress
                : signInErrors.fields.identifier
              )?.longMessage ||
              (mode === "sign-up"
                ? signUpErrors.fields.emailAddress
                : signInErrors.fields.identifier
              )?.message
            }
          >
            {(props) => (
              <Input
                {...props}
                {...credentialsForm.register("email")}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                disabled={isAuthenticationPending}
              />
            )}
          </Field>
          {isOrganizerSignup && (
            <Field
              label="Phone number"
              hint="You can start with 0. We will format it for you."
              error={credentialsForm.formState.errors.phone?.message}
            >
              {(props) => (
                <div className="relative">
                  <span
                    className="pointer-events-none absolute inset-y-0 left-3 flex items-center border-r border-line pr-3 text-sm text-muted"
                    aria-hidden="true"
                  >
                    +234
                  </span>
                  <Input
                    {...props}
                    {...credentialsForm.register("phone")}
                    type="tel"
                    autoComplete="tel-national"
                    aria-label="Phone number, Nigeria, country code +234"
                    className="pl-20"
                    disabled={isAuthenticationPending}
                  />
                </div>
              )}
            </Field>
          )}
          <Field
            label="Password"
            error={
              credentialsForm.formState.errors.password?.message ||
              (mode === "sign-up"
                ? signUpErrors.fields.password
                : signInErrors.fields.password
              )?.longMessage ||
              (mode === "sign-up"
                ? signUpErrors.fields.password
                : signInErrors.fields.password
              )?.message
            }
          >
            {(props) => (
              <div className="relative">
                <Input
                  {...props}
                  {...credentialsForm.register("password")}
                  aria-describedby={
                    [
                      props["aria-describedby"],
                      mode === "sign-up" ? passwordChecklistId : undefined,
                    ]
                      .filter(Boolean)
                      .join(" ") || undefined
                  }
                  type={isPasswordVisible ? "text" : "password"}
                  autoComplete={
                    mode === "sign-up" ? "new-password" : "current-password"
                  }
                  className="pr-20"
                  disabled={isAuthenticationPending}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  className="absolute right-1 top-1"
                  aria-label={
                    isPasswordVisible ? "Hide password" : "Show password"
                  }
                  aria-pressed={isPasswordVisible}
                  onClick={() => setPasswordVisible(!isPasswordVisible)}
                >
                  {isPasswordVisible ? "Hide" : "Show"}
                </Button>
              </div>
            )}
          </Field>
          {isOrganizerSignup && (
            <Field
              label="Confirm password"
              error={credentialsForm.formState.errors.confirm_password?.message}
            >
              {(props) => (
                <Input
                  {...props}
                  {...credentialsForm.register("confirm_password")}
                  type={isPasswordVisible ? "text" : "password"}
                  autoComplete="new-password"
                  disabled={isAuthenticationPending}
                />
              )}
            </Field>
          )}
          {mode === "sign-up" && (
            <PasswordChecklist
              id={passwordChecklistId}
              password={signupPassword}
            />
          )}
          {mode === "sign-in" && (
            <Button
              variant="ghost"
              size="sm"
              className="!px-0"
              onClick={() => {
                passwordRecoveryForm.setValue(
                  "email",
                  credentialsForm.getValues("email"),
                );
                setAuthenticationError("");
                setAuthenticationStep("recovery");
              }}
            >
              Forgot password?
            </Button>
          )}
          <div id="clerk-captcha" />
          {mode === "sign-up" && (
            <TermsConsent
              checked={termsAccepted}
              onChange={(checked) => {
                setTermsAccepted(checked);
                if (checked) setTermsError("");
              }}
              error={termsError}
            />
          )}
          <Button
            type="submit"
            className="primary-button w-full"
            loading={isAuthenticationPending}
            disabled={!isLoaded || (mode === "sign-up" && !termsAccepted)}
          >
            {mode === "sign-up" ? "Create account" : "Sign in"}
          </Button>
          {!isLoaded && authenticationLoadTimedOut ? (
            <Alert>
              Sign-in could not connect. Your details have not been submitted.
              Check your connection, then reload this page.
              <Button
                type="button"
                variant="ghost"
                onClick={() => window.location.reload()}
              >
                Reload sign-in
              </Button>
            </Alert>
          ) : (
            !isLoaded && (
              <p className="text-sm text-muted" role="status">
                Connecting securely...
              </p>
            )
          )}
        </form>
      )}
      {authenticationStep === "recovery" && (
        <form
          className="space-y-5"
          noValidate
          onSubmit={passwordRecoveryForm.handleSubmit((values) =>
            performAuthenticationAction(async () => {
              assertAuthenticationSucceeded(
                await signIn.create({ identifier: values.email }),
              );
              setAuthenticationStep("reset-code");
              assertAuthenticationSucceeded(
                await signIn.resetPasswordEmailCode.sendCode(),
              );
            }),
          )}
        >
          <p className="text-sm text-muted">
            Enter your account email to receive a password reset code.
          </p>
          <Field
            label="Email address"
            error={
              passwordRecoveryForm.formState.errors.email?.message ||
              signInErrors.fields.identifier?.longMessage ||
              signInErrors.fields.identifier?.message
            }
          >
            {(props) => (
              <Input
                {...props}
                {...passwordRecoveryForm.register("email")}
                type="email"
                autoComplete="email"
                disabled={isAuthenticationPending}
              />
            )}
          </Field>
          <Button
            type="submit"
            className="primary-button w-full"
            loading={isAuthenticationPending}
            disabled={!isLoaded}
          >
            Send reset code
          </Button>
        </form>
      )}
      {!["credentials", "recovery", "new-password"].includes(
        authenticationStep,
      ) && (
        <form
          ref={verificationFormElement}
          className="space-y-5"
          noValidate
          onSubmit={verificationForm.handleSubmit(({ code: value }) =>
            performAuthenticationAction(async () => {
              if (authenticationStep === "verify-email") {
                assertAuthenticationSucceeded(
                  await signUp.verifications.verifyEmailCode({ code: value }),
                );
                if (signUp.status !== "complete")
                  throw new Error(
                    "Additional account information is required. Please contact support.",
                  );
                await activateAuthenticatedSession(true);
              } else if (authenticationStep === "reset-code") {
                assertAuthenticationSucceeded(
                  await signIn.resetPasswordEmailCode.verifyCode({
                    code: value,
                  }),
                );
                verificationForm.reset();
                setAuthenticationStep("new-password");
              } else {
                assertAuthenticationSucceeded(
                  await (authenticationStep === "totp"
                    ? signIn.mfa.verifyTOTP({ code: value })
                    : authenticationStep === "phone"
                      ? signIn.mfa.verifyPhoneCode({ code: value })
                      : signIn.mfa.verifyEmailCode({ code: value })),
                );
                verificationForm.reset();
                await continueSignIn();
              }
            }),
          )}
        >
          {isOrganizerEmailCheck ? (
            <EmailConfirmation
              email={signUp.emailAddress ?? credentialsForm.getValues("email")}
            />
          ) : (
            <p className="text-sm text-muted">
              {authenticationStep === "totp"
                ? "Enter the code from your authenticator app."
                : authenticationStep === "phone"
                  ? "Enter the verification code sent to your phone."
                  : "Check your email and enter your verification code to continue."}
            </p>
          )}
          <Field
            label="Verification code"
            error={
              verificationForm.formState.errors.code?.message ||
              (mode === "sign-up"
                ? signUpErrors.fields.code
                : signInErrors.fields.code
              )?.longMessage ||
              (mode === "sign-up"
                ? signUpErrors.fields.code
                : signInErrors.fields.code
              )?.message
            }
          >
            {(props) => (
              <Controller
                name="code"
                control={verificationForm.control}
                render={({ field }) => (
                  <VerificationCodeInput
                    {...props}
                    {...field}
                    disabled={isAuthenticationPending}
                    // Like most two-step sign-ins: the sixth digit checks the code,
                    // no extra click. The button stays for retries.
                    onComplete={() =>
                      window.setTimeout(() =>
                        verificationFormElement.current?.requestSubmit(),
                      )
                    }
                  />
                )}
              />
            )}
          </Field>
          <Button
            type="submit"
            className="primary-button w-full"
            loading={isAuthenticationPending}
            disabled={
              !isLoaded || !isCompleteVerificationCode(verificationCode)
            }
          >
            {isOrganizerEmailCheck
              ? "I’ve confirmed my email"
              : "Verify and continue"}
          </Button>
          {authenticationStep !== "totp" && (
            <Button
              variant="ghost"
              disabled={isAuthenticationPending || !isLoaded}
              onClick={() =>
                performAuthenticationAction(resendVerificationCode)
              }
            >
              {isOrganizerEmailCheck
                ? "Resend confirmation email"
                : "Resend code"}
            </Button>
          )}
          {isOrganizerEmailCheck && (
            <div className="space-y-3 border-t border-line pt-4 text-sm leading-relaxed text-muted">
              <p>
                Didn&apos;t receive it? Check your spam folder or confirm that
                your email address is correct.
              </p>
              <Button
                variant="ghost"
                size="sm"
                className="!px-0"
                disabled={isAuthenticationPending || !isLoaded}
                onClick={() =>
                  performAuthenticationAction(async () => {
                    assertAuthenticationSucceeded(await signUp.reset());
                    verificationForm.reset();
                    setAuthenticationStep("credentials");
                  })
                }
              >
                Change email address
              </Button>
            </div>
          )}
        </form>
      )}
      {authenticationStep === "new-password" && (
        <form
          className="space-y-5"
          noValidate
          onSubmit={newPasswordForm.handleSubmit((values) =>
            performAuthenticationAction(async () => {
              assertAuthenticationSucceeded(
                await signIn.resetPasswordEmailCode.submitPassword({
                  password: values.password,
                  signOutOfOtherSessions: true,
                }),
              );
              newPasswordForm.reset();
              await continueSignIn();
            }),
          )}
        >
          <Field
            label="New password"
            error={
              newPasswordForm.formState.errors.password?.message ||
              signInErrors.fields.password?.longMessage ||
              signInErrors.fields.password?.message
            }
          >
            {(props) => (
              <Input
                {...props}
                {...newPasswordForm.register("password")}
                aria-describedby={[
                  props["aria-describedby"],
                  newPasswordChecklistId,
                ]
                  .filter(Boolean)
                  .join(" ")}
                type="password"
                autoComplete="new-password"
                disabled={isAuthenticationPending}
              />
            )}
          </Field>
          <PasswordChecklist
            id={newPasswordChecklistId}
            password={resetPassword}
          />
          <Button
            type="submit"
            className="primary-button w-full"
            loading={isAuthenticationPending}
            disabled={!isLoaded}
          >
            Save password and continue
          </Button>
        </form>
      )}
      {authenticationStep !== "credentials" && (
        <Button
          variant="ghost"
          disabled={isAuthenticationPending}
          onClick={() =>
            performAuthenticationAction(async () => {
              assertAuthenticationSucceeded(
                await (mode === "sign-up" ? signUp.reset() : signIn.reset()),
              );
              credentialsForm.resetField("password");
              verificationForm.reset();
              newPasswordForm.reset();
              setAuthenticationStep("credentials");
            })
          }
        >
          Back to {mode === "sign-up" ? "sign up" : "sign in"}
        </Button>
      )}
    </div>
  );
}

import { button, type ButtonTone } from "../ui/styles";

/**
 * A plain GET form to the preview sign-in route (fixture mode only). A form, not a <Link>, because
 * the target is a route handler that sets a cookie and redirects: it needs a full navigation.
 */
export function PreviewSignIn({
  as,
  next,
  tone = "paper",
  className,
  children,
}: {
  as: "firstSignUp" | "signedIn" | "guest";
  next?: string;
  tone?: ButtonTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <form action="/dev/sign-in" method="get" className={className}>
      <input type="hidden" name="as" value={as} />
      {next && <input type="hidden" name="next" value={next} />}
      <button className={button(tone, "md", "w-full")}>{children}</button>
    </form>
  );
}

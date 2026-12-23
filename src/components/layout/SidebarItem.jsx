import Link from "next/link";
import { cn } from "@/lib/utils";

export function SidebarBadge({ count, className }) {
  if (!count) return null;
  return (
    <span className={cn("flex h-5 min-w-5 flex-shrink-0 items-center justify-center rounded-full bg-primary-600 px-1.5 text-[11px] font-bold text-white", className)}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * One sidebar row: a link when `href` is given, otherwise a button.
 * `nested` is a row inside a group; `trailing` goes at the right edge.
 */
export default function SidebarItem({ icon: Icon, label, href, onClick, active = false, badge = 0, collapsed = false, nested = false, trailing, ...rest }) {
  const className = cn(
    "relative flex w-full items-center gap-3 py-1.5 pl-2 text-left text-nav font-medium transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600",
    nested && "pl-3 text-sm",
    active
      ? "rounded-l bg-primary-50 pr-[17px] font-semibold text-primary-600 shadow-soft dark:bg-primary-950/40 dark:text-primary-300"
      : "mr-3.5 w-[calc(100%-0.875rem)] rounded-md pr-2 text-gray-800 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white",
    active && !nested && "text-section",
  );
  const content = (
    <>
      <span
        className={cn(
          "flex h-[26px] w-[26px] flex-shrink-0 items-center justify-center rounded-[7px]",
          active ? "bg-primary-600 text-white" : nested ? "" : "bg-gray-50 dark:bg-gray-800",
        )}
      >
        <Icon className="h-3.5 w-3.5" strokeWidth={2.5} />
      </span>
      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {!collapsed && <SidebarBadge count={badge} />}
      {!collapsed && trailing}
      {collapsed && badge > 0 && (
        <span className="absolute left-7 top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-primary-600 dark:border-gray-900" />
      )}
      {active && <span className="absolute inset-y-0 right-0 w-[5px] bg-primary-600" />}
    </>
  );
  const props = {
    className,
    onClick,
    "aria-current": active && href ? "page" : undefined,
    title: collapsed ? label : undefined,
    "aria-label": collapsed ? (badge > 0 ? `${label}, ${badge}` : label) : undefined,
    ...rest,
  };
  // prefetch off: the sidebar lists every page, and each one is rendered per request.
  return href ? <Link href={href} prefetch={false} {...props}>{content}</Link> : <button type="button" {...props}>{content}</button>;
}

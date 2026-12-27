import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { User } from "../api";
import { AlertBell } from "./AlertBell";
import { UserMenu } from "./UserMenu";

export function HeaderActions({
  link,
  version,
  kbId,
  user,
  signedOut,
}: {
  /** 最左那个链接：去哪、写什么 */
  link: { to: "/" | "/docs"; label: string };
  version?: string;
  kbId?: string;
  user: User | null | undefined;
  /** 没登录时放在铃铛与用户菜单位置上的东西（Docs 页的「登录」）；缺省什么都不放 */
  signedOut?: ReactNode;
}) {
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-3">
      <Link to={link.to} className="u-navlink">
        {link.label}
      </Link>
      {user ? (
        <>
          {/* 告警角标跟着人走，不跟着页面走：读文档、改账户的时候库照样在跑 */}
          <AlertBell />
          <UserMenu user={user} version={version} kbId={kbId} />
        </>
      ) : (
        signedOut
      )}
    </div>
  );
}

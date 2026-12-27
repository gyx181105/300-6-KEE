"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { KeeLogo } from "@/components/KeeLogo";
import { ThemeSwitch } from "@/components/ThemeSwitch";

export default function LoginPage() {
  const router = useRouter();
  const params = useSearchParams();
  const errorRef = useRef<HTMLDivElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const reason = params.get("reason");
  const [error, setError] = useState(
    reason === "expired"
      ? "会话已过期，请重新登录"
      : reason === "forbidden"
        ? "当前账号无权访问运营中心"
        : reason === "unavailable"
          ? "认证服务不可用，请重试"
          : "",
  );

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const response = await fetch("/api/ops/v1/session/login", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const body = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(body.error?.message ?? "登录失败");
      return;
    }
    router.push("/overview");
  }

  return (
    <main className="ops-login">
      <div className="ops-login-card">
        <div className="ops-pair">
          <div className="ops-logo" style={{ height: "auto", paddingLeft: 0 }}>
            <KeeLogo />
          </div>
          <ThemeSwitch />
        </div>
        <h1 style={{ fontSize: 22, margin: "18px 0 6px" }}>KEE SaaS 运营管理中心</h1>
        <p className="ops-muted">仅平台超级管理员可登录。只读查看，业务写操作仍在原后台完成。</p>
        <form onSubmit={onSubmit}>
          <label htmlFor="ops-email">邮箱</label>
          <input
            id="ops-email"
            className="ops-input"
            autoComplete="username"
            placeholder="邮箱"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <label htmlFor="ops-password">密码</label>
          <input
            id="ops-password"
            type="password"
            className="ops-input"
            autoComplete="current-password"
            placeholder="密码"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {error ? (
            <div ref={errorRef} tabIndex={-1} style={{ color: "var(--red)", fontSize: 13, marginTop: 10 }}>
              {error}
            </div>
          ) : null}
          <button className="ops-btn" style={{ width: "100%", marginTop: 16 }} disabled={busy}>
            {busy ? "登录中" : "登录"}
          </button>
        </form>
      </div>
    </main>
  );
}

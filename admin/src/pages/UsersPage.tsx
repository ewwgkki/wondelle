import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "../supabase";
import type { Page } from "../App";
import { Layout } from "../components/Layout";
import { extractErrorMessage } from "../lib/errors";
import { useLanguage } from "../lib/i18n";

type RegisteredUser = {
  user_id: string;
  email: string;
  created_at: string;
};

type PaidUser = {
  user_id: string;
  email: string;
  credits_purchased: number;
  credits_used: number;
  full_unlock_before: string | null;
  is_tester: boolean;
};

type Tester = {
  email: string;
  note: string | null;
  added_at: string;
  is_registered: boolean;
};

export function UsersPage({ navigate }: { navigate: (page: Page) => void }) {
  const { t, tf } = useLanguage();
  const [registered, setRegistered] = useState<RegisteredUser[] | null>(null);
  const [paid, setPaid] = useState<PaidUser[] | null>(null);
  const [testers, setTesters] = useState<Tester[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testerEmail, setTesterEmail] = useState("");
  const [testerNote, setTesterNote] = useState("");
  const [testerBusy, setTesterBusy] = useState(false);
  const [testerStatus, setTesterStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const [
      { data: registeredRows, error: registeredError },
      { data: paidRows, error: paidError },
      { data: testerRows, error: testerError },
    ] = await Promise.all([
      supabase.rpc("admin_registered_users"),
      supabase.rpc("admin_paid_users"),
      supabase.rpc("admin_list_internal_testers"),
    ]);
    const loadError = registeredError ?? paidError ?? testerError;
    if (loadError) {
      setError(loadError.message);
      return;
    }
    setRegistered((registeredRows ?? []) as RegisteredUser[]);
    setPaid((paidRows ?? []) as PaidUser[]);
    setTesters((testerRows ?? []) as Tester[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAddTester(e: FormEvent) {
    e.preventDefault();
    const email = testerEmail.trim().toLowerCase();
    if (!email) return;
    setTesterBusy(true);
    setTesterStatus(null);
    const { data, error: addError } = await supabase.rpc("admin_add_internal_tester", {
      p_email: email,
      p_note: testerNote.trim() || null,
    });
    setTesterBusy(false);
    if (addError) {
      setTesterStatus({ ok: false, text: t("testersActionFailedPrefix") + extractErrorMessage(addError) });
      return;
    }
    setTesterStatus({ ok: true, text: tf(data ? "testersAddedActive" : "testersAddedPending", email) });
    setTesterEmail("");
    setTesterNote("");
    await load();
  }

  async function handleRemoveTester(email: string) {
    if (!window.confirm(tf("testersRemoveConfirm", email))) return;
    setTesterBusy(true);
    setTesterStatus(null);
    const { error: removeError } = await supabase.rpc("admin_remove_internal_tester", { p_email: email });
    setTesterBusy(false);
    if (removeError) {
      setTesterStatus({ ok: false, text: t("testersActionFailedPrefix") + extractErrorMessage(removeError) });
      return;
    }
    setTesterStatus({ ok: true, text: tf("testersRemoved", email) });
    await load();
  }

  if (error) {
    return (
      <Layout subtitle={t("usersSubtitle")} active="users" navigate={navigate}>
        <div className="status error">
          {t("loadFailedPrefix")}
          {error}
        </div>
      </Layout>
    );
  }

  if (!registered || !paid || !testers) {
    return (
      <Layout subtitle={t("usersSubtitle")} active="users" navigate={navigate}>
        <div>{t("loadingText")}</div>
      </Layout>
    );
  }

  return (
    <Layout subtitle={t("usersSubtitle")} active="users" navigate={navigate}>
      <h2>{t("usersRegisteredHeading")}</h2>
      {registered.length === 0 ? (
        <div>{t("usersNoneRegistered")}</div>
      ) : (
        <table className="stats-table">
          <thead>
            <tr>
              <th>{t("usersColId")}</th>
              <th>{t("usersColEmail")}</th>
              <th>{t("usersColSignupDate")}</th>
            </tr>
          </thead>
          <tbody>
            {registered.map((u) => (
              <tr key={u.user_id}>
                <td>{u.user_id}</td>
                <td>{u.email}</td>
                <td>{new Date(u.created_at).toLocaleString("zh-CN")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>{t("usersPaidHeading")}</h2>
      {paid.length === 0 ? (
        <div>{t("usersNonePaid")}</div>
      ) : (
        <table className="stats-table">
          <thead>
            <tr>
              <th>{t("usersColEmail")}</th>
              <th>{t("usersColCredits")}</th>
              <th>{t("usersColFullUnlock")}</th>
              <th>{t("usersColAccountType")}</th>
            </tr>
          </thead>
          <tbody>
            {paid.map((u) => (
              <tr key={u.user_id}>
                <td>{u.email}</td>
                <td>{u.credits_purchased > 0 ? tf("usersCreditsStatus", u.credits_used, u.credits_purchased) : t("usersDash")}</td>
                <td>{u.full_unlock_before ? tf("usersFullUnlockSince", u.full_unlock_before) : t("usersDash")}</td>
                <td>{u.is_tester ? t("usersTesterLabel") : t("usersPaidLabel")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>{t("testersHeading")}</h2>
      <p className="subtitle" style={{ marginBottom: 12 }}>{t("testersIntro")}</p>
      <form className="row" style={{ flexDirection: "row", marginBottom: 12 }} onSubmit={handleAddTester}>
        <input
          type="email"
          required
          style={{ flex: 2 }}
          placeholder={t("testersEmailPlaceholder")}
          value={testerEmail}
          onChange={(e) => setTesterEmail(e.target.value)}
        />
        <input
          type="text"
          style={{ flex: 2 }}
          placeholder={t("testersNotePlaceholder")}
          value={testerNote}
          onChange={(e) => setTesterNote(e.target.value)}
        />
        <button type="submit" disabled={testerBusy || !testerEmail.trim()}>
          {testerBusy ? t("testersAdding") : t("testersAddButton")}
        </button>
      </form>
      {testerStatus && <div className={`status ${testerStatus.ok ? "ok" : "error"}`}>{testerStatus.text}</div>}
      {testers.length === 0 ? (
        <div>{t("testersNone")}</div>
      ) : (
        <table className="stats-table">
          <thead>
            <tr>
              <th>{t("usersColEmail")}</th>
              <th>{t("testersColNote")}</th>
              <th>{t("testersColAddedAt")}</th>
              <th>{t("testersColStatus")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {testers.map((x) => (
              <tr key={x.email}>
                <td>{x.email}</td>
                <td>{x.note ?? t("usersDash")}</td>
                <td>{new Date(x.added_at).toLocaleString("zh-CN")}</td>
                <td>{x.is_registered ? t("testersStatusActive") : t("testersStatusPending")}</td>
                <td>
                  <button type="button" className="danger" disabled={testerBusy} onClick={() => handleRemoveTester(x.email)}>
                    {t("testersRemoveButton")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Layout>
  );
}

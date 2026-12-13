import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { LoginPage } from "./pages/LoginPage";
import { UploadPage } from "./pages/UploadPage";
import { GalleryPage } from "./pages/GalleryPage";
import { EditPage } from "./pages/EditPage";
import { StatsPage } from "./pages/StatsPage";
import { MessagesPage } from "./pages/MessagesPage";
import { MarkEditorPage } from "./pages/MarkEditorPage";
import { SettingsPage } from "./pages/SettingsPage";
import { UsersPage } from "./pages/UsersPage";

export type Page =
  | { name: "upload" }
  | { name: "gallery" }
  | { name: "edit"; id: string }
  | { name: "stats" }
  | { name: "messages" }
  | { name: "marks" }
  | { name: "settings" }
  | { name: "users" };

// 页面状态跟地址栏用查询参数（?page=...）同步，而不是改路径——这样部署到
// 任何静态服务器都不用额外配"所有路径 fallback 到 index.html"这种路由规则
// （查询参数不影响服务器选哪个文件，路径不变的话 Web Station/Vercel 等
// 默认配置直接能用）。同步的目的是让浏览器的前进/后退按钮认得这些"子页面"
// ——之前只是内存里切 state，地址栏从来没变过，点编辑再点浏览器的后退键，
// 浏览器完全不知道进过这个子页面，直接跳出整个 app 之前访问的页面。
function pageToSearch(page: Page): string {
  switch (page.name) {
    case "gallery":
      return "";
    case "upload":
      return "?page=upload";
    case "edit":
      return `?page=edit&id=${encodeURIComponent(page.id)}`;
    case "stats":
      return "?page=stats";
    case "messages":
      return "?page=messages";
    case "marks":
      return "?page=marks";
    case "settings":
      return "?page=settings";
    case "users":
      return "?page=users";
  }
}

function searchToPage(search: string): Page {
  const params = new URLSearchParams(search);
  const name = params.get("page");
  if (name === "upload") return { name: "upload" };
  if (name === "stats") return { name: "stats" };
  if (name === "messages") return { name: "messages" };
  if (name === "marks") return { name: "marks" };
  if (name === "settings") return { name: "settings" };
  if (name === "users") return { name: "users" };
  if (name === "edit") {
    const id = params.get("id");
    if (id) return { name: "edit", id };
  }
  return { name: "gallery" };
}

export function App() {
  const [session, setSession] = useState<"loading" | "signed-out" | "signed-in">("loading");
  const [page, setPageState] = useState<Page>(() => searchToPage(window.location.search));

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ? "signed-in" : "signed-out");
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession ? "signed-in" : "signed-out");
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    function handlePopState() {
      setPageState(searchToPage(window.location.search));
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  function navigate(next: Page) {
    setPageState(next);
    window.history.pushState(null, "", window.location.pathname + pageToSearch(next));
  }

  if (session === "loading") return null;
  if (session === "signed-out") return <LoginPage />;

  switch (page.name) {
    case "upload":
      return <UploadPage navigate={navigate} />;
    case "gallery":
      return <GalleryPage navigate={navigate} />;
    case "edit":
      return <EditPage id={page.id} navigate={navigate} />;
    case "stats":
      return <StatsPage navigate={navigate} />;
    case "messages":
      return <MessagesPage navigate={navigate} />;
    case "marks":
      return <MarkEditorPage navigate={navigate} />;
    case "settings":
      return <SettingsPage navigate={navigate} />;
    case "users":
      return <UsersPage navigate={navigate} />;
  }
}

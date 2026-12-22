let showingComments = false;
const list = document.querySelector("#entries");
const filter = document.querySelector("#page");
const review = document.querySelector("#review");
const status = document.querySelector("#status");
const pendingCount = document.querySelector("#pending-count");
const login = document.querySelector("#login");
const panel = document.querySelector("#panel");

function element(tag, text = "") {
  const result = document.createElement(tag);
  result.textContent = text;
  return result;
}

function commentText(text) {
  const paragraph = element("p");
  for (const part of text.split(/(https?:\/\/[^\s<>"'，。！？、]+)/gi)) {
    const clean = part.replace(/[.,;!?)\]}]+$/, "");
    const url = /^https?:\/\//i.test(clean) && URL.canParse(clean) ? new URL(clean) : null;
    if (!url || url.username || url.password) { paragraph.append(part); continue; }
    const link = element("a", clean);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer nofollow ugc";
    paragraph.append(link, part.slice(clean.length));
  }
  return paragraph;
}

async function request(path, data) {
  const response = await fetch("/admin/api/" + path, { signal: AbortSignal.timeout(12000), ...(data ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data)
  } : {}) });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

async function refresh() {
  const selected = filter.value;
  const { entries: rows, pending, unprocessed } = await request("comments" + (selected ? "?page=" + encodeURIComponent(selected) : ""));
  if (selected !== filter.value) return;
  login.hidden = true;
  panel.hidden = !showingComments;
  document.querySelector("#studio-overview").hidden = showingComments;
  document.querySelector("#studio-actions").hidden = false;
  document.querySelector("#workspace-pending").textContent = "待审核 "+pending+" 条 · 未处理 "+unprocessed+" 条";
  pendingCount.textContent = "待审核：" + pending + " 条 · 未处理：" + unprocessed + " 条";
  list.replaceChildren();
  const visible = rows.filter(row => !review.value || row.status === review.value);
  if (!visible.length) list.append(element("p", "这个筛选条件下暂无留言。"));
  for (const row of visible) {
    const card = element("article");
    const approved = row.status === "approved";
    card.append(element("h2", row.nickname + (approved ? " · 已公开" : " · 待审核")),
      element("small", row.page), commentText(row.body));
    const reply = element("textarea");
    reply.setAttribute("aria-label", "回复内容");
    reply.maxLength = 2000;
    reply.value = row.reply;
    card.append(reply);
    for (const [action, label] of [[approved ? "hide" : "approve", approved ? "撤下" : "审核通过"], ["reply", "保存回复"], ["delete", "删除"]]) {
      const button = element("button", label);
      button.disabled = action === "reply" && !approved;
      button.addEventListener("click", async () => {
        if (action === "delete" && !confirm("删除这条留言？")) return;
        button.disabled = true;
        status.textContent = "";
        try {
          await request("moderate/" + row.id, { action, reply: reply.value });
          await refresh();
        } catch {
          status.textContent = "操作失败，请检查内容或重新登录。";
          button.disabled = false;
        }
      });
      card.append(button);
    }
    list.append(card);
  }
}
function showLogin() {
  list.replaceChildren();
  pendingCount.textContent = "";
  panel.hidden = true;
  showingComments = false;
  document.querySelector("#studio-overview").hidden = true;
  document.querySelector("#studio-actions").hidden = true;
  login.hidden = false;
}
function load() {
  refresh().catch(error => {
    if (error.message === "401") showLogin();
    else status.textContent = "无法读取留言，请稍后再试。";
  });
}
login.addEventListener("submit", async event => {
  event.preventDefault();
  const button = login.querySelector("button");
  button.disabled = true;
  status.textContent = "正在登录…";
  try {
    await request("login", { key: login.elements.key.value.trim() });
    login.reset();
    status.textContent = "";
    await refresh();
  } catch (error) {
    status.textContent = error.message === "429" ? "尝试过多，请稍后再试。" : error.message === "401"
      ? "登录失败，请检查站主密钥。" : "连接后台失败，请稍后重试。";
  } finally { button.disabled = false; }
});
document.querySelector("#logout").addEventListener("click", async () => {
  try {
    await request("logout", {});
    showLogin();
    status.textContent = "已退出登录。";
  } catch { status.textContent = "退出请求失败，请重试。"; }
});
for (const select of [filter, review]) select.addEventListener("change", load);
document.querySelector("#refresh").addEventListener("click", load);
load();

document.querySelector("#open-comments").onclick=()=>{showingComments=true;load();};
document.querySelector("#workspace-home").onclick=()=>{showingComments=false;load();};

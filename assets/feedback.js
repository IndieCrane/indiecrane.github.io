(() => {
  const local = location.protocol === "http:" && location.hostname === "127.0.0.1";
  const apiOrigin = local ? "" : document.querySelector('meta[name="feedback-api"]')?.content ?? "";
  const active = local || /^https:\/\/[\w.-]+\.workers\.dev$/.test(apiOrigin);
  const tr = (zh, en) => document.documentElement.lang === "en" ? en : zh;
  async function api(path, data) {
    const response = await fetch(apiOrigin + "/api/" + path, data === undefined ? {} : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }

  function node(tag, text) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function commentText(text) {
    const paragraph = node("p");
    for (const part of text.split(/(https?:\/\/[^\s<>"'，。！？、]+)/gi)) {
      const clean = part.replace(/[.,;!?)\]}]+$/, "");
      const url = /^https?:\/\//i.test(clean) && URL.canParse(clean) ? new URL(clean) : null;
      if (!url || url.username || url.password) { paragraph.append(part); continue; }
      const link = node("a", clean);
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer nofollow ugc";
      paragraph.append(link, part.slice(clean.length));
    }
    return paragraph;
  }

  function message(error) {
    return {
      rate: tr("操作太频繁，请稍后再试。", "Too many attempts. Please try again later."),
      login: tr("密码不正确或登录已过期。", "Incorrect password or expired session."),
      private_info: tr("请勿在公开留言中填写邮箱。", "Please leave email addresses out of public comments."),
      pending: tr("请先审核通过这条留言。", "Approve this comment before replying.")
    }[error.message] ?? tr("操作失败，请检查输入或稍后再试。", "The request failed. Check the form or try later.");
  }

  async function loadComments(area) {
    const list = area.querySelector(".feedback-list");
    const entries = await api("comments?page=" + encodeURIComponent(area.closest("main").dataset.project));
    list.replaceChildren();
    if (!entries.length) list.append(node("p", tr("暂无已公开的留言。", "No public comments yet.")));
    for (const entry of entries) {
      const article = node("article");
      article.className = "feedback-comment";
      article.append(node("strong", entry.nickname), commentText(entry.body));
      if (entry.reply) {
        const reply = node("blockquote");
        reply.append(commentText(tr("站主回复：", "Site owner: ") + entry.reply));
        article.append(reply);
      }
      list.append(article);
    }
  }

  function mount() {
    const area = document.querySelector("#feedback");
    if (!area || area.dataset.bound || !active) return;
    area.dataset.bound = "true";
    const form = area.querySelector("form");
    const status = area.querySelector("[role=status]");
    area.querySelector(".feedback-offline").hidden = true;
    form.hidden = false;
    loadComments(area).catch(error => { status.textContent = message(error); });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const button = form.querySelector("button");
      button.disabled = true;
      try {
        const { nickname, body, website } = form.elements;
        const data = { page: area.closest("main").dataset.project, nickname: nickname.value,
          body: body.value, website: website.value };
        await api("comments", data);
        form.reset();
        status.textContent = tr("已提交，审核通过后会公开显示。", "Submitted for moderation.");
      } catch (error) {
        status.textContent = message(error);
      } finally {
        button.disabled = false;
      }
    });
  }

  const admin = document.querySelector("#feedback-admin");
  if (admin && local) {
    const login = admin.querySelector("#feedback-login");
    const panel = admin.querySelector("#feedback-panel");
    const list = admin.querySelector("#feedback-admin-list");
    const status = admin.querySelector("[role=status]");
    const pendingCount = admin.querySelector("#feedback-pending-count");
    const filter = admin.querySelector("#feedback-page");
    const review = admin.querySelector("#feedback-review");
    async function refresh() {
      const { entries, pending, unprocessed } = await api("admin/comments");
      pendingCount.textContent = "待审核：" + pending + " 条 · 未处理：" + unprocessed + " 条";
      login.hidden = true;
      panel.hidden = false;
      list.replaceChildren();
      const visible = entries.filter(item => (!filter.value || item.page === filter.value) && (!review.value || item.status === review.value));
      if (!visible.length) list.append(node("p", "这个筛选条件下暂无留言。"));
      for (const entry of visible) {
        const card = node("article");
        card.className = "feedback-comment";
        const approved = entry.status === "approved";
        card.append(node("h2", entry.nickname + (approved ? " · 已公开" : " · 待审核")),
          node("small", entry.page), commentText(entry.body));
        const actions = node("div");
        actions.className = "feedback-actions";
        const reply = node("textarea");
        reply.value = entry.reply;
        reply.maxLength = 2000;
        reply.setAttribute("aria-label", "回复内容");
        for (const [label, action] of [[approved ? "撤下" : "审核通过", approved ? "hide" : "approve"], ["回复", "reply"], ["删除", "delete"]]) {
          const button = node("button", label);
          button.disabled = action === "reply" && !approved;
          button.addEventListener("click", async () => {
            if (action === "delete" && !confirm("删除这条留言和截图？")) return;
            button.disabled = true;
            try {
              await api("admin/moderate/" + entry.id, { action, reply: reply.value });
              await refresh();
            } catch (error) {
              status.textContent = message(error);
              button.disabled = false;
            }
          });
          actions.append(button);
        }
        card.append(reply, actions);
        list.append(card);
      }
      if (!list.children.length) list.append(node("p", "暂无相关留言。"));
    }

    login.addEventListener("submit", async event => {
      event.preventDefault();
      try {
        await api("login", { password: login.elements.password.value });
        login.reset();
        status.textContent = "";
        await refresh();
      } catch (error) { status.textContent = message(error); }
    });
    admin.querySelector("#feedback-refresh").addEventListener("click", () => refresh().catch(error => { status.textContent = message(error); }));
    for (const select of [filter, review]) select.addEventListener("change", () => refresh().catch(error => { status.textContent = message(error); }));
    admin.querySelector("#feedback-logout").addEventListener("click", async () => {
      await api("admin/logout", {});
      list.replaceChildren();
      pendingCount.textContent = "";
      panel.hidden = true;
      login.hidden = false;
    });
    refresh().catch(() => {});
  }
  mount();
  document.addEventListener("site:page", mount);
  document.addEventListener("site:language", () => {
    const area = document.querySelector("#feedback[data-bound]");
    if (area) loadComments(area).catch(() => {});
  });
})();

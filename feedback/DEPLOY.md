# 免费层部署

网站继续使用 GitHub Pages。留言和审核使用 Cloudflare Workers Free 和 D1 Free，采用账号自带的 workers.dev 地址。留言仅收集访客自选的必填昵称和正文。图片通过正文中的链接提供，审核通过后连同正文公开。

1. 确认 Cloudflare 账号使用 Workers Free，通过 Wrangler 浏览器授权。不要把 API Token 或后台密钥发到公开仓库、页面或聊天记录中。
2. 在免费套餐创建 crane-feedback D1 库。从 wrangler.example.toml 生成本机部署配置，写入库 ID，应用 migrations/，并设置随机 RATE_SECRET。
3. 部署到自带的 workers.dev 地址并关闭版本预览地址。生成 32 字节随机密钥，以小写十六进制保存在站主本机。把密钥文本的 SHA-256 校验值保存为 Worker secret ADMIN_KEY_HASH。通过 /admin/ 登录，只有完成登录才能读取和修改管理数据。会话用安全 Cookie 保存，每次登录有效一小时，可以主动退出。
4. 验证匿名提交、未登录后台权限、审核、撤下、回复和删除。站主确认后，在 GitHub Pages 页面头加入 feedback-api 的 Worker 地址，更新静态资源版本并发布。

首版包含蜜罐、单来源频率限制、全站每日提交上限和人工审核。来源只保存带密钥的散列，计数记录定期清除。

不启用要求付款资料的 Zero Trust，也不启用付费套餐、对象存储、邮件或自定义域名。

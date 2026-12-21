# indiecrane.github.io
IndiePixel / 雨宫竹鹤的个人站。游戏记录、汉化分享和个人随笔。

## 修改内容

- 首页简介和项目卡片在 `index.html`，项目详情在 `projects/`。HTML 标签内写中文，`data-en` 写英文。
- `assets/site-data.js` 集中存放建站和更新时间、补丁发布信息及独立曲目列表。
- 新增内容时可以先写成 Markdown 并按内容类型整理，再为已准备好的内容添加页面和导航。沿用现有页头、页脚和共享样式。公开页面保留 `noindex`，外链使用 `target="_blank" rel="noopener noreferrer"`。

## 补丁和歌单

- 补丁发布后，以项目文件名（去掉 `.html`）作为 `releases` 的键，填写实际补丁版本、兼容版本和 Release 的 ZIP 下载地址。只有填写地址后才显示下载链接。
- 曲目独立填写歌名、歌手和获准公开使用的音频及封面地址。歌词条目的 `time` 是起始秒数，可加 `translation` 作为第二行。相对资源路径从站点根目录算起。
- 修改网站内容后，将 `updated` 更新为实际改动日期。播放器的跨页续播按 HTTP(S) 网站工作，本地测试可在仓库根目录运行 `python -m http.server 8000`。

## 收藏卡片

有原图时，把文件放到 `assets/images/`。在 `.collection-card` 的文字区之前添加同样结构的图片链接，`href` 指向原图，`src` 可以使用本地缩略图。点击图片会在当前页打开大图。

```html
<a class="collection-photo" href="../assets/images/nty-physical.jpg">
  <img src="../assets/images/nty-physical.jpg" alt="《NO, THANK YOU!!!》实体版"
       data-en-alt="The physical edition of NO, THANK YOU!!!" loading="lazy">
</a>
```

## 友链

把实际站点添加到 `assets/site-data.js` 的 `friends` 数组。每条可填写 `name`、`description`、`url`、`avatar`，以及可选的 `nameEn` 和 `descriptionEn`。头像可以使用站点根目录下的相对路径，例如 `assets/images/文件名.jpg`。只有站名和站外地址是必填项。

## 游戏档案

在 `assets/site-data.js` 的 `gameLog` 里分别更新 `favorites`（心头好）、`waiting`（正在燥候）、`otome`（日乙最爱）和 `rankings`（历年榜单）。在 `englishTitles` 里用中文名对应英文名，切换语言时会自动替换。榜单以 `games` 数组的顺序排名，每年新增一条 `{ year, games }`，保留以前的条目。当前只展示游戏名称，后续可在榜单记录里补充封面、测评链接和通关信息。

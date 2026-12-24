# Crane's Save File
IndiePixel / 雨宫竹鹤的个人站。游戏记录、汉化分享和个人随笔。

## 汉化项目

| 项目 | 汉化类型及署名 | 适用版本与安装 |
| --- | --- | --- |
| [患者S的救赎](projects/patient-s-remedy.html) | 雨宫竹鹤 IndiePixel 独立制作的中文汉化补丁。 | 适用版本待确认，安装说明见 [Steam 汉化指南](https://steamcommunity.com/sharedfiles/filedetails/?id=3815801904)。 |
| [NO, THANK YOU!!!](projects/no-thank-you.html) | 原民间汉化组负责原译，雨宫竹鹤 IndiePixel 将其移植并适配至 Steam 版。 | 面向已购买 Steam 版的玩家，具体兼容版本和安装步骤见 [Steam 汉化指南](https://steamcommunity.com/sharedfiles/filedetails/?id=3817896610)。 |
| [The Evolving World: Catalyst Wake](projects/catalyst-wake.html) | 雨宫竹鹤 IndiePixel & Codex。AI 辅助汉化，Extra 和开发者发言已汉化，界面仍为英文。 | 适用版本待确认，安装说明见 [Steam 汉化指南](https://steamcommunity.com/sharedfiles/filedetails/?id=3818932142)。 |
| [クラブ・スーサイド](projects/club-suicide.html) | Konata-NewVegas 原汉化，雨宫竹鹤 IndiePixel 补全文本，联合发布。 | Steam 版，以项目页面安装说明为准。 |

使用补丁前，请准备自己的游戏本体，并核对指南或 Release 中列出的适用版本和安装步骤。GitHub Releases 只存放获准分发的补丁文件，不收录完整游戏。各项目详情页提供 [Chinese-Patches Releases](https://github.com/IndieCrane/Chinese-Patches/releases) 中已发布补丁的 ZIP 直链。

## 修改内容

- 首页简介和项目卡片在 `index.html`，项目详情在 `projects/`。HTML 标签内写中文，`data-en` 写英文。
- `assets/site-data.js` 集中存放建站和更新时间、补丁发布信息及独立曲目列表。
- 新增内容时可以先写成 Markdown 并按内容类型整理，再为已准备好的内容添加页面和导航。沿用现有页头、页脚和共享样式。公开页面保留 `noindex`，外链使用 `target="_blank" rel="noopener noreferrer"`。

## 补丁和歌单

- 补丁发布后，以项目文件名（去掉 `.html`）作为 `releases` 的键，填写实际补丁版本、附件更新日期（YYYY-MM-DD）、兼容版本和 Release 的 ZIP 下载地址。旧版本仍可在补丁仓库的 Releases 中找到。只有填写地址后才显示下载链接。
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

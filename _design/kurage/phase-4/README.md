# Kurage　/　海洋版全站回归

**第四阶段已通过，海洋版已发布并完成线上复查。**　[打开Kurage](https://puresaber.github.io/)　[验收清单](../验收清单.md)　·　[精简版实拍](../phase-3/README.md)　·　[设计原稿](../phase-1/README.md)

| 版本 | 用途 |
| --- | --- |
| [8c6ba59](https://github.com/PureSaber/puresaber.github.io/commit/8c6ba59c65f9134f2fb07e585d62dc5777840e2c) | 海洋版发布前的线上版本，作为回退基准 |
| [72ba966](https://github.com/PureSaber/puresaber.github.io/commit/72ba966cacf0a99e5ac7455979850c71d9447c4a) | 站主验收通过的精简版菜单和动画控制 |
| [2450cdc](https://github.com/PureSaber/puresaber.github.io/commit/2450cdc24c225bef5ec22c55b3785edc77235027) | 本轮候选代码，已补齐浏览器后退时的搜索状态与指南站标。后续的截图和文档保存在Jekyll构建范围外 |

## 正式发布 · 2026年12月31日

站主确认后，将[验收版本004364d](https://github.com/PureSaber/puresaber.github.io/commit/004364d59d16516ac5789f8a271f0d519d9ba07d)合入main。GitHub Pages构建1525239739于13:53:09 UTC完成，[部署任务52976593751](https://github.com/PureSaber/puresaber.github.io/actions/runs/52976593751)成功。以下截图来自公开域名，浏览器使用全新会话。

| [桌面首页](live/desktop.png) | [手机模拟](live/phone.png) | [开始菜单](live/mobile-menu.png) |
| --- | --- | --- |
| ![桌面海洋版](live/desktop.png) | <img width="145" src="live/phone.png" alt="手机首页"> | <img width="145" src="live/mobile-menu.png" alt="四项菜单"> |

- Chrome桌面1280×720和模拟触屏390×844均加载233条搜索记录。[桌面搜索](live/desktop-search.png)和[手机搜索](live/mobile-search.png)均返回Docker、Docker Desktop、Docker Compose。收藏刷新后保留，进入站内分类后返回仍有3条结果。
- [开始菜单](live/desktop-menu.png)仅保留收藏夹、最近访问、关于Kurage和我的GitHub。暂停与恢复动画可用。模拟触屏打开工具后能在最近访问中找到，暂停记录后再打开资源不会新增记录。
- 从首页逐个打开六个文件夹，复查[工具筛选](live/tools.png)、[手机应用搜索](live/mobile.png)、[组件生态](live/components.png)、[资源搜索](live/resources.png)、[学习路线](live/learn.png)和[公开项目](live/projects.png)。Windows且支持MCP的工具24项，Python组件32项，公开项目28项，结果与预览一致。
- 旧首页部署分类锚点、带参数及锚点的插件地址、量化交易员详情及AI工作流指南均能打开。受测流程中未出现HTTP错误、脚本异常或浏览器控制台报错。
- 两张海底背景、水母精灵图与站标的线上文件和本地构建逐字节一致。两份样式、三份脚本和目录索引统一换行后内容一致。
- **新增线上缺陷为0项。** 结果限于本次实测范围，未使用手机真机或Safari、Firefox。

## 本地检查 · 2026年12月31日

在Windows上以Jekyll 4.3.2安全模式构建。用Playwright在Chrome 159.0.8154.113检查全站，在Edge 159.0.4402.78复查导航、历史与精简菜单。桌面视口为1920×1080、1366×768和1280×720，手机模拟视口为390×844、360×800。没有使用手机真机或Safari、Firefox。

以改版前的构建为对照，两个版本的目录数据未改动，搜索索引SHA-256均为`e1926c3d69243cac774f46f4189673d778e6580826b3ccf12008e77df688afdc`。对照分类标题、条目、顺序和站内外链接，比较每次筛选后的可见条目及数量。外部站点只比对地址。

| 检查 | 操作和预期 | 结果 |
| --- | --- | --- |
| [工具](filter-tools.png) | 5个平台选项和5个MCP选项交叉组合，核对25组结果 | 通过。155项，Windows且支持MCP为24项，MCP双向为5项 |
| [组件](legacy-plugin.png) | 逐项切换类型、生态、功能与宿主，检查旧插件地址 | 通过。45项，Python为32项，VS Code为9项 |
| 资源与首页 | 比对33份资源与全站233条搜索记录的分类目标，搜索Docker、pandas、回测、多词及空白输入 | 通过。分类目标全部存在。Docker有3项，pandas有4项，回测有18项 |
| [手机应用](app-search.png) | 核对平台、用途分类和搜索。搜索「魔法集市 Lite」进入归档再查看全部 | 通过。在用171项，归档2项，命中归档1项 |
| [学习路线](careers.png) | 检查6个分区锚点、7条学科路线及4个职业详情直达路径 | 通过。含旧量化交易员地址 |
| [项目与服务](public-projects.png) | 切换公开、私有和全部，按仓库名搜索 | 通过。公开28项，私有64项，共92项。搜索vault-unified命中1项 |

## 导航与异常情况

- 原有六个路径均能通过鼠标、键盘和模拟触屏打开。开关脚本两种情况下均测试六个入口、后退和前进。禁用脚本后，目录仍有分类链接。
- 逐一打开62个旧首页锚点，核对相应标题锚点存在。访问`/plugins/?host=VS%20Code&kind=plugin#component-prettier`时，保留查询串和锚点进入组件目录，正确筛选并定位Prettier。
- 模拟索引加载失败，首页仍能浏览六个文件夹，下一次搜索可重试。禁用存储后仍可搜索、访问目录及在本页收藏。原先暂停动画和访问记录的偏好仍然生效。
- 最终构建遍历24个HTML入口，检查页面链接、脚本、图标和样式等428个不同的站内请求地址。未发现失效锚点、站内404、未捕获脚本异常或控制台错误。链接检查范围不含第三方服务可用性。

## 问题与复测

1. 浏览器重建首页后，搜索框为空。从结果进入目录时将关键词保留在当前浏览器历史条目中。实测从Docker分类后退恢复3条结果，前进回到原分类，清空后不再恢复旧关键词。关键词不写入网址或收藏列表。
2. 原AI工作流指南缺少站标声明，Chrome会请求不存在的`/favicon.ico`。补上站标路径后，重新遍历全站未复现。
3. 并发本地检查时，预览服务器一度拒绝3个图标请求。单独访问均返回200。提高本机预览服务的连接队列容量后，以同一构建重跑通过。未改动图标或线上服务配置。

## 发布与回退

GitHub Pages从main根目录构建。发布前已核对远端基准8c6ba59和设计分支004364d，合入时没有冲突。线上截图与报告随后归档到_design目录。

如出现首页无法使用、目录丢项或导航大面积失败，先核对实际构建版本及静态资源缓存。若确定由本次发布引起，用新提交撤销本次站点代码的改动，保留设计档案及后续无关提交。对照8c6ba59再次核验Pages构建、首页和六个入口。未执行线上回退。

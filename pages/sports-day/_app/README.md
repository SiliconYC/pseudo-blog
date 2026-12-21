# 阳光田园亲子运动会

## 给老师的使用说明

1. 在系统浏览器打开[报名管理](https://kids-field-day-demo.web.app/#admin)，用该活动获授权的 Google 账号登录。家长不需要 Google 账号。选择“我是老师”只会改变参赛身份。
2. 点击“复制班级链接”或“报名海报”，只分享给本班。链接结尾的 `#join=…` 必须保留。直接打开[网站首页](https://kids-field-day-demo.web.app/)或 [GitHub Pages 首页](https://siliconyc.github.io/pseudo-blog/pages/sports-day/)只能在本机试填。主、备用班级链接共用一份正式名单。
3. 家长点首页的“选项目报名”，或直接点项目所在行。填小名，选好陪同家人或参赛队伍，点“确认报名”。请勿填写真实全名、手机号和住址。只有看到“报名成功”或在名单里核实后才算报上。限额项目共 35 席，幼儿拔河另外计数。汇总按报名人次或家庭组数统计，一人可报多项。
4. 列表和选项里的“已报名”不能点击。请在原设备、原浏览器、原入口打开“我的报名”，查看、修改、取消或批量更名。同一项目还有名额时，可展开“为其他家人报名”，另填称呼。换入口或清理浏览器后可以按称呼查找，再请老师更正。清除名片只清除自动填入的称呼，已报项目需要单独取消。
5. 管理页可按项目和关键词查找。选中一个项目即可补录家长私信的报名。导出 CSV 只导出当前筛选结果，含备注，请保存在受控位置。发群用“复制接龙名单”，其中不含备注。点击“截止报名”并确认后，家长可以查看名单，管理员仍可补录、更正或重新开放。

### 网络不通时

两站独立托管静态文件，报名都要连接 Firebase 身份验证和数据库。数据库位于[香港区](https://firebase.google.com/docs/firestore/locations)（`asia-east2`）。大陆网络能否访问还取决于当地运营商、设备和浏览器。发群前，建议用家长常用的微信和移动数据试一次实际报名及取消。

- 主网页无法打开时可换备用链接。两个入口都打不开时，直接私发老师小名、项目及陪同家人。
- 网页能打开但未连接时，可生成待确认的纯文字，私发给老师。网络恢复后不会自动提交。先核对名单，再决定是否补录。
- 已点确认但没有回执时，请先看“我的报名”和接龙。切勿反复提交。老师补录前也应查重。

## 数据与权限

- `src/firebase.web.json` 只放 [Firebase Web 应用公开配置](https://firebase.google.com/docs/projects/api-keys)。项目的管理员邮箱、班级邀请码和正式报名数据均在 Firestore。请勿提交凭据、完整邀请链接、海报、导出文件、调试日志或真实报名截图。
- 本机名片与试填记录存在当前站点的浏览器存储中。正式报名依赖 [Firebase 匿名登录](https://firebase.google.com/docs/auth/web/anonymous-auth)。同一个浏览器身份可代多位家人报名。重名会提示，不以昵称认领别人的记录。
- 掌握完整链接的人可以查看班级接龙和在开放期间提交报名。邀请码不能替代实名审核。请仅发本班。管理权限由 [Firestore 规则](https://firebase.google.com/docs/firestore/security/rules-conditions)核对 Google 登录方式、已验证邮箱和服务端授权记录。
- `days/{code}/roster` 只提供接龙称呼、项目、角色和时间。`entries` 另存所属身份、登记称呼、备注及对应的展示卡片，限本人或管理员读取。限额项目用固定名额文档，事务检查版本并成对写入两处，规则验证项目、角色、名额和时间。批量操作按每 8 项一批处理，中途失败会提示已处理的数量。
- 班级报名截止后不会自动删除。活动结束后按园方要求保管或清理数据。如果要清理，请在控制台核对活动和留存要求，处理两份子集合、活动文档及本地导出文件。仅更改管理员配置不会让旧链接失效。

### 项目所有者维护

当前项目 `kids-field-day-demo` 的 Authentication 已启用匿名及 Google 登录。网站管理员需要在默认 Firestore 数据库的 `settings/organizer` 文档中配置字符串 `email` 和 `code`。更换管理员时只修改 `email`，使用新管理员的已验证 Google 邮箱。项目控制台权限和网站管理员身份分开管理。

新开独立活动时，用安全随机数生成 18 字节并编码为 36 位小写十六进制字符串，在 `days/{code}` 创建布尔字段 `open`，再将 `settings/organizer.code` 指向新活动。先处理旧班级访问权限和数据留存，再更换入口。更换邀请码不会迁移旧记录。

## 开发与发布

保留参考工程的 React、TypeScript 和项目设置。Motion 和 CSS 负责视图切换、弹窗、名单、数字和进度条的缓动。页面支持系统的减少动态效果设置。图标、字体子集、插图以及脚本全部同站加载。正式数据模块和管理员制图模块按需加载。素材来源见 [credits.txt](../credits.txt)。

在本目录使用 Node.js 22.16 以上版本、npm 和 Java 25。首次安装 Playwright 浏览器和 Firebase 模拟器需要联网。

```powershell
npm ci
$env:PLAYWRIGHT_SKIP_BROWSER_GC = '1'
npx playwright install --only-shell chromium webkit
npm test
npm run dev
```

- `npm test` 包含类型检查、业务测试、生产构建、Firestore 规则和 Chromium、WebKit 浏览器测试。集成测试只使用本机 `demo-sports-day` 模拟器。请预留 18080、19099 和 4189 端口。浏览器测试产物在仓库根目录的 `本地测试留痕/运动会/报名/`。
- `npm run dev` 在 <http://127.0.0.1:4173/> 预览构建结果。根路径是本机试填。开发测试不要附上正式邀请码。
- 修改项目或容量时同步更新 `src/data/events.ts`、`firestore.rules` 和测试。修改素材后更新来源和许可证。
- `npm run build` 从本目录的模板及源码生成 `dist/`，另同步上级目录的 `index.html`、`bundle/` 和图标。GitHub Pages 从仓库 `dev` 根目录发布，需连同这些静态产物一起提交。各页通过相对路径加载资源。
- 使用有项目权限的账号执行 `npx firebase login` 后，`npm run deploy` 会重新构建并发布该项目的 Firestore 规则及 Firebase Hosting。部署清单只取 `dist/`，不上传源码目录和本机配置。上线后分别核对两站的班级名单，测试数据使用单独的活动。

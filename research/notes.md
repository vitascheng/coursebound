# Research Notes: CourseBound 老师端简化方案

**Status:** complete
**Depth:** Deep

## Plan

- **Question:** 如何让第一次使用 CourseBound 的老师快速完成发布资料、回复问题和了解学情，而不先学习内部功能结构？
- **Scope:** 研究教学平台、课程发布工具、讨论社区、内容编辑器与交互原则；审查现有老师端。只提交修改方案，不修改应用界面、数据和权限。
- **Audience:** 产品负责人，中文说明；拟议软件文案保持英文。
- **Deliverable:** 有来源的研究报告、现状诊断、推荐导航与关键流程、优先级、验收标准，以及一项等待审批的实施计划。

## Focus Areas

| # | Area | Status | Sources |
|---|---|---|---|
| 1 | Google Classroom、Canvas、Moodle 的教学内容组织 | complete | 6 |
| 2 | Thinkific、Teachable、Podia 的课程发布 | complete | 5 |
| 3 | Ed Discussion、Piazza、Circle、Discourse 的讨论与回复 | complete | 4 |
| 4 | Notion、Ghost、WordPress 的编辑与发布 | complete | 6 |
| 5 | 渐进呈现、首次使用、状态反馈与无障碍原则 | complete | 5 |

## Coverage Checklist

- [x] 复杂感：现有主导航叠加工具页签、资料生命周期术语、重复说明和同级操作；来自实现审查，不冒充用户测试。
- [x] 准备/编排/发布/讨论：文件库和教学路径可分开；可见性不能只看一个“发布”。[@lms-flow-02-canvas-penn-organizing] [@gapfill-publication-02-canvas-publish-items]
- [x] 首页：保留既定 chat-first，常用任务可见、低频工具二级呈现；具体任务顺序为待测试设计建议。[@ux-evidence-01-nng-progressive-disclosure]
- [x] Files 与 Handout：保留独立入口，补足下一步衔接，不以合并入口掩盖数据语义。[@lms-flow-02-canvas-penn-organizing] [@lms-flow-04-boston-college-module-design]
- [x] 安全：草稿、预览、发布对象分别表达；不取消人工审核或改变权限。[@course-publish-05-teachable-preview] [@publishing-ui-04-notion-sharing]
- [x] 交互依据：渐进呈现、按需帮助、清楚输入标签；具体尺寸/按钮数是建议，不是竞品统一标准。[@gapfill-onboarding-02-nng-contextual-help] [@ux-evidence-03-w3c-labels-instructions]
- [x] 分阶段：先导航/Workspace/Files，再 Handout/公告/问题区，最后首次使用验证；旧路径兼容，功能不删除。
- [x] 真实测试：列出新教师任务、时间目标、误发布检查；完成率和“高级感”尚无实测结论，写入局限。

## Findings Log

_[@key] markers reference sources in research/sources.json; they become numbered citations in the final report._

### 当前应用

- 主导航：Workspace、Student questions、Files、Handout、Privacy。
- Workspace 二级页签：Chat、Class update、Weekly report、Recitation、Quiz。
- 全站头部同时展示连接状态、在线/演示切换、账号角色和退出。
- 资料存在准备/审核/发布与 Handout 组织两层操作；需解释可见性，不能假装为同一状态。
- 已明确的边界：Workspace 保持 chat-first；Files 独立主导航；Handout 页内编辑；文件审核和正文编辑全屏；分类默认折叠。

### 内容组织与发布

- Google Classroom：Classwork 的 Create / Material、Topic 和草稿/发布选项。[@lms-flow-01-google-classroom-materials] [@lms-flow-06-google-classroom-topics]
- Canvas：Files 管文件、Modules 编排学习路径；隐藏导航不是撤销访问权限。[@lms-flow-02-canvas-penn-organizing]
- Canvas 官方模块指南：Publish module only 与 Publish module and all items 是不同操作；不简化成“目录发布就代表全部内容已发布”。[@gapfill-publication-02-canvas-publish-items]
- Moodle：Edit mode 按需出现编辑动作，课程设置另放。[@lms-flow-05-warwick-moodle-editing]
- Thinkific/Teachable/Podia：章节/课次就近增加内容；Thinkific 新编辑器明确标注 beta，不当作所有账户现状。[@course-publish-01-thinkific-builder] [@course-publish-02-teachable-sections-lessons] [@course-publish-03-podia-create]
- OpenLearn/BC：强调课程顺序和一致组织；不把课程规划建议变成阻断式必填表单。[@course-publish-04-openlearn-quickstart] [@lms-flow-04-boston-college-module-design]

### 编辑与问题处理

- Ghost：预览/发布从编辑器顶部进入，高级设置另放；官方页面没有证明必须出现最终发布确认框。[@gapfill-publication-01-ghost-publishing] [@publishing-ui-05-ghost-settings]
- Notion：已有链接不等于已有权限；协作和公开网页发布要分开理解。[@publishing-ui-04-notion-sharing] [@publishing-ui-06-notion-sharing-guide]
- WordPress：选中内容才出现块工具栏，设置可收起；不照搬整个后台。[@publishing-ui-07-wordpress-ui-handbook] [@publishing-ui-03-wordpress-editor]
- Ed/Piazza：待答问题、教师回答和公告有可辨识语义；不能因此把私密 AI 对话合并进公共讨论。[@discussion-flow-01-ed-discussion-faculty] [@discussion-flow-04-piazza-instructor-guide]
- Circle/Discourse：上下文空间与列表/详情/回复模式；Discourse 原始指南较旧，仅借鉴稳定模式。[@discussion-flow-03-circle-navigation] [@discussion-flow-05-discourse-new-users]

### 首次使用与简洁的边界

- 常用能力留在初始层，低频能力按需出现；不以隐藏导航实现“极简”。[@ux-evidence-01-nng-progressive-disclosure]
- GOV.UK：先简化任务，再考虑长事务任务清单；不直接把老师首页做成复杂 setup checklist。[@ux-evidence-02-govuk-task-list]
- W3C：输入需要足够标签和说明，不能只剩占位文字或无名图标。[@ux-evidence-03-w3c-labels-instructions]
- Carbon：区分首次无数据、搜索无结果和错误；给出明确的下一步。[@gapfill-onboarding-01-carbon-empty-states]
- NN/g：帮助出现在需要时，可关闭且能再找回，不强制开屏长教程。[@gapfill-onboarding-02-nng-contextual-help]

## Conflicts & Open Questions

- 官方产品文档可验证自身功能，但不能单独证明“更容易上手”或“更高级”。
- 尚未进行新老师实测；效率目标不能写成已实现效果。
- 不把“减少屏幕上按钮”误当成“减少完成任务所需操作”。
- 已统一来源评分：机构/标准 Tier 1、专业 UX 指导 Tier 2、厂商产品/设计文档 Tier 3；厂商操作文档能证明其操作，但不能证明 CourseBound 的易用性提升。
- 已按保存的抓取时间核对研究日期为 2026-12-01；不采用中间摘要误写的日期或未核实的搜索更新时间。
- 已复核六个主要参考产品的近期更新搜索；不将 API、商业或无关新功能纳入简化范围。记录见 research/freshness-check.md。

## Gaps

- 已补齐：Ghost 预览/发布和 Canvas 模块/内容分别发布的官方流程。
- 已补齐：Carbon 空状态、NN/g 按需新手帮助。
- 转入局限：没有实测首次使用教师的任务时间、准确率、对视觉高级感的偏好。
- 转入局限：未逐个登录竞品账户或审查其全部角色/移动端差异；不报告为现场体验。
- 转入局限：Ghost 是否有最终发布确认框未由所读页面确认；本产品确认边界来自自身风险，不伪称竞品统一做法。

## Deliverable

- 完整报告：research/coursebound-instructor-simplification.md。
- 引用：26 份已保存全文，编号已按正文出现顺序生成，引用及证据文件检查通过。
- 实施范围：保守简化老师端；已准备一项等待审批的计划，未修改应用界面。

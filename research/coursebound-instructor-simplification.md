# CourseBound 老师端：简洁化研究与改版建议

**Research Date:** 2026-12-01  
**Depth:** Deep  
**Sources Consulted:** 26  
**状态：** 待审批。本轮只研究和规划，未修改应用界面、教学数据或权限。

## Executive Summary｜结论先说

我的建议不是删掉一半功能，也不是重做成另一个 Canvas，而是让老师在每个页面只需回答三个问题：**我现在能做什么、下一步是什么、学生能看到什么。** 从现有实现看，主要负担来自功能层级、技术术语、发布语义和同屏信息竞争，并不只是配色或按钮数量。这是基于实现审查和参考产品文档作出的诊断，尚不是对真实教师行为的实测结论。

本次比较了 13 个教学、课程发布、讨论和内容编辑平台，并查阅教学机构、设计系统和无障碍指南。比较中值得借鉴的是：Google Classroom 的明确创建入口，Canvas 对文件库与学习路径的区分，Ed/Piazza 对问题处理的明确语义，以及 Ghost、Notion、WordPress 对编辑、设置和发布的分层。它们并非都“极简”，更不能据此声称某一家已被证明最适合 CourseBound；应借鉴具体模式，而不是照搬整套后台。[[1]](https://support.google.com/edu/classroom/answer/9123621?hl=en&ref_topic=11599384&co=GENIE.Platform%3DDesktop) [[2]](https://infocanvas.upenn.edu/instructors/organizing-your-course) [[3]](https://support.wharton.upenn.edu/help/ed-discussion-for-faculty) [[4]](https://education.med.ubc.ca/technology-resources/education-tools/piazza-guide-for-instructors) [[5]](https://ghost.org/help/publishing-content) [[6]](https://www.notion.com/help/share-your-work) [[7]](https://developer.wordpress.org/block-editor/explanations/user-interface)

**推荐采用保守改版：保留四个教学主入口和现有业务逻辑，先统一主次、术语与下一步提示。** Workspace 继续以对话为主；Files 保持独立；Handout 保持页内编辑；文件的 Review index / Edit content 保持全屏。版本保护、人工审核、草稿与已发布分离，以及学生隐私均不以“简化”为名取消。具体布局、按钮数量和尺寸是本方案的设计建议，不是外部研究给出的通用最优值。

## Background｜当前为什么显得复杂

本轮审查了真实老师端的导航、Workspace、Files 列表及上传/审核入口、Handout 编辑结构、问题区相关实现，并查看了公开的只读教师演示。只读演示使用虚构数据，且部分结构已落后于真实老师端；因此不把它当成全部老师页面的现场验证。本轮没有登录真实教师账户，也没有用真实教师进行任务测试。

现有工具解决了很多真实问题，但不少内部边界直接出现在教学界面上。主导航中有 Workspace、Student questions、Files、Handout、Privacy；Workspace 内又并列 Chat、Class update、Weekly report、Recitation、Quiz。进入 AI 对话后，老师还要理解数据来源、时间范围、隐私说明和结果模式。Files 则要求老师理解上传、解析、审核、发布、版本和课程页面摆放之间的关系。这些都需要保留，但不应同时成为老师的第一道学习题。

| 当前观察 | 可能给新老师造成的疑问 | 调整重点 |
|---|---|---|
| 主导航和五个工具页签同时争夺注意力 | 我该先处理课程、问答，还是使用 AI？ | 主导航按教学区域，页内按当前任务 |
| Files 和 Handout 都与“资料”有关 | 上传完了为什么还要去另一个地方？ | 一句话解释职责，并在完成后给下一步 |
| Review index、indexing、版本号等直接显露 | 我必须先理解技术流程吗？ | 用教师语言表达动作，技术详情按需查看 |
| 同一资源分两层展示多个动作 | 哪个按钮才是现在该点的？ | 按状态给一个明确的下一步 |
| 健康状态、演示切换、身份和退出常驻头部 | 这些是否都是上课前必须设置的？ | 正常时降低技术信息存在感，异常时明确提示 |
| 多处提示边界、权限、数据来源 | 我是不是随时可能操作错误？ | 去重，但把关键告知留在真正做决定的位置 |
| 只读演示仍保留旧 Files 页签 | 为什么演示与真实端结构不同？ | 改版时同步只读示例，不接入真实教师数据 |

上述“疑问”是待验证的风险假设，不是假装收集到的教师原话。

## Key Findings｜参考产品如何处理这些问题

### 1. 教学平台把内容组织与日常动作放在明确的上下文里

Google Classroom 的资料创建使用 Classwork 下的 Create → Material，并在该流程中处理附件、主题和发布选择。Topic 用来组织不同教学内容；学生只看到包含已发布帖子的主题。它值得借鉴的不是要求 CourseBound 换一套名称，而是创建入口、当前位置和结果之间的关系容易用一句话解释。[[1]](https://support.google.com/edu/classroom/answer/9123621?hl=en&ref_topic=11599384&co=GENIE.Platform%3DDesktop) [[8]](https://support.google.com/edu/classroom/answer/9093681?co=GENIE.Platform%3DDesktop&hl=en)

Canvas 的大学使用指南把 Files 描述成文件库，把 Modules 描述成按周、主题或单元编排的学习路径。宾大甚至建议向学生隐藏 Files 导航、从教学页面链接所需文件。这里重要的是区分“存放”和“教学组织”，不是照搬其隐藏策略；隐藏导航也不等于撤销文件权限。Boston College 则强调模块应形成一致、可理解的课程路线。[[2]](https://infocanvas.upenn.edu/instructors/organizing-your-course) [[9]](https://cdil.bc.edu/resources/canvas/canvas-design/module-design-creating-a-course-roadmap)

| 平台 | 文档明确描述的模式 | 对 CourseBound 的取舍 |
|---|---|---|
| Google Classroom | Create / Material；Topic 组织；Post、Schedule、Save draft。[[1]](https://support.google.com/edu/classroom/answer/9123621?hl=en&ref_topic=11599384&co=GENIE.Platform%3DDesktop) [[8]](https://support.google.com/edu/classroom/answer/9093681?co=GENIE.Platform%3DDesktop&hl=en) | 借鉴清楚的入口和发布状态，不增加暂不需要的定时功能 |
| Canvas | Files 管理资源，Modules 编排学习路径。[[2]](https://infocanvas.upenn.edu/instructors/organizing-your-course) | 保留 Files 与 Handout，但把两者关系和下一步解释清楚 |
| Moodle | 打开 Edit mode 后再出现内容编辑动作，课程设置另有位置。[[10]](https://warwick.ac.uk/services/digitallearning/support/guides/moodle-guides/mdl-51/) | Handout 阅读状态保持干净，进入编辑才出现结构工具 |

Moodle 的这一点来自大学操作指南，不代表每个定制部署的界面都相同；我们只借鉴“需要编辑时再显露编辑动作”的分层。[[10]](https://warwick.ac.uk/services/digitallearning/support/guides/moodle-guides/mdl-51/)

### 2. 课程发布工具擅长就近添加内容，但不值得照搬全部功能

Thinkific 新版编辑器在章节中添加课次，并支持课次内的组合内容；文档明确强调页内编辑和学习者视图。该文档同时标注新版仍处于 beta，因此不能当作所有 Thinkific 账户的共同现状。Teachable 使用 Section / Lesson，Podia 也在课程内部添加课次和可选分组；这些模式都把“添加到哪里”放在当前结构中，而不是要求先去一个独立配置中心。[[11]](https://support.thinkific.com/hc/en-us/articles/37783573725463-How-to-Add-Content-and-Configure-Your-Course-in-the-New-Course-Builder) [[12]](https://support.teachable.com/en/articles/11682453-sections-and-lessons) [[13]](https://help.podia.com/en/articles/11370361-creating-an-online-course)

| 平台 | 可核实的做法 | 借鉴与限制 |
|---|---|---|
| Thinkific | 在章节内添加课次，课次内组合内容，提供预览与发布。[[11]](https://support.thinkific.com/hc/en-us/articles/37783573725463-How-to-Add-Content-and-Configure-Your-Course-in-the-New-Course-Builder) | 借鉴就近添加；不照搬商业化配置，注意新版 beta 范围 |
| Teachable | Section / Lesson；课次发布和公开预览分别设置。[[12]](https://support.teachable.com/en/articles/11682453-sections-and-lessons) | 借鉴明确层级，不把“预览”误写成“对外可见” |
| Podia | 创建课程后直接添加课次，可选分组并拖动排序。[[13]](https://help.podia.com/en/articles/11370361-creating-an-online-course) | 借鉴内容优先，不新增繁琐的课程创建向导 |

Teachable 还明确区分 Admin、Student 和 Public 预览，说明同样叫“预览”，实际看到的内容可能不同。CourseBound 应准确标注当前显示的是已发布学生页，还是教师正在编辑的草稿；没有实现草稿预览，就不能把已发布页面包装成草稿预览。[[14]](https://support.teachable.com/en/articles/11682499-preview-your-school-and-products)

OpenLearn 的课程规划建议有助于理解内容顺序与学习目标，但不意味着应该给每个老师增加必填规划表。在目前已有一门课程的 CourseBound 中，继续新增“Create course”或重做课程管理层级，会偏离这次简化目标。[[15]](https://www.open.edu/openlearncreate/mod/book/view.php?chapterid=37083&id=234459)

### 3. 讨论平台把“找问题”和“写回复”围绕同一条问题组织

Ed Discussion 的教师指南提供 unanswered、unresolved 等筛选，Piazza 的教师指南区分 Question、Instructor answer 和用于公告的 Note。它们说明“要老师处理的是什么”可以直接成为界面语言。CourseBound 不必搬来所有筛选和管理功能，更不应把公告、公开问题和学生私密 AI 对话混成一条信息流。[[3]](https://support.wharton.upenn.edu/help/ed-discussion-for-faculty) [[4]](https://education.med.ubc.ca/technology-resources/education-tools/piazza-guide-for-instructors)

| 平台 | 可核实的做法 | 对 CourseBound 的启示 |
|---|---|---|
| Ed Discussion | 未回答/未解决等筛选；公告是可辨认的类型。[[3]](https://support.wharton.upenn.edu/help/ed-discussion-for-faculty) | 聚焦待处理问题；只显示有真实数据支撑的状态 |
| Piazza | 教师答案与 follow-up discussion 区别明确；Note 可表达公告。[[4]](https://education.med.ubc.ca/technology-resources/education-tools/piazza-guide-for-instructors) | 回复入口紧贴问题，教师身份在实际回复处清楚表达 |
| Circle | 先进入 Space，再出现该空间的导航和发帖动作。[[16]](https://help.circle.so/p/basics/getting-started/navigating-circle-on-desktop?locale=en) | “发到哪里”应有上下文，不再增加一套全局功能目录 |
| Discourse | 主题列表、详情和回复编辑器衔接；支持继续草稿。[[17]](https://meta.discourse.org/t/understanding-discourse-for-new-users/96331?tl=en) | 保留当前列表—详情模型，优化连续回复而非重做一切 |

Circle 的这些描述来自官方帮助文档；Discourse 的指南原始发布较早，只用于参考长期稳定的交互模式，不据此断言最新界面的每个按钮位置。[[16]](https://help.circle.so/p/basics/getting-started/navigating-circle-on-desktop?locale=en) [[17]](https://meta.discourse.org/t/understanding-discourse-for-new-users/96331?tl=en)

### 4. 内容编辑器的简洁来自分层，不是取消设置或安全边界

Ghost 把预览、发布和排期放在编辑器顶部，把标签、访问范围、元数据等放到独立设置菜单。WordPress 的块工具栏随选中的内容出现，文档和高级设置则在可收起的侧栏中。这给 Handout 的启发是让内容居中、结构工具就近出现，而不是把整个课程页面改成全屏后台。[[5]](https://ghost.org/help/publishing-content) [[18]](https://ghost.org/help/post-settings) [[7]](https://developer.wordpress.org/block-editor/explanations/user-interface)

| 产品 | 可核实的做法 | 不应照搬的部分 |
|---|---|---|
| Ghost | 写作、预览/发布与文章设置分层。[[5]](https://ghost.org/help/publishing-content) [[18]](https://ghost.org/help/post-settings) | 订阅分层、邮件投递等与当前课程场景无关 |
| Notion | 协作权限与网页公开发布有不同语义。[[6]](https://www.notion.com/help/share-your-work) [[19]](https://www.notion.com/help/guides/understanding-notions-sharing-settings) | 不能照搬“公开到互联网”；拿到链接也不一定有权限 |
| WordPress | 内容区、上下文工具栏、可收起设置栏；草稿与发布分开。[[20]](https://wordpress.org/documentation/article/wordpress-block-editor/) [[7]](https://developer.wordpress.org/block-editor/explanations/user-interface) | 不复制复杂管理后台，也不默认采用全屏编辑 |

Notion 的文档明确说明复制链接本身不赋予访问权限，协作与公开发布还需分别理解。WordPress 也明确描述 Save draft、View 和 Publish 的不同用途。这些是保留清楚状态的依据，不是让 CourseBound 减少权限检查的理由。[[6]](https://www.notion.com/help/share-your-work) [[19]](https://www.notion.com/help/guides/understanding-notions-sharing-settings) [[20]](https://wordpress.org/documentation/article/wordpress-block-editor/)

尤其要避免把“资料已准备好”“资料已发布”“已放到 Handout”三个状态合成一个模糊的 Published。Canvas 官方文档本身就区分 Publish module only 与 Publish module and all items；目录发布和内容可见性并不天然是同一回事。[[21]](https://community.instructure.com/en/en/kb/articles/660890-how-do-i-publish-or-unpublish-a-module-as-an-instructor)

### 5. 新手友好需要可发现性，不能只追求视觉上的空

NN/g 的渐进呈现建议默认保留少量重要选项，低频和高级选项按需出现；GOV.UK 明确建议先简化任务，再考虑为长流程增加任务清单；W3C 则要求在需要输入时提供足够的标签或说明。综合这些指导，简化应当减少老师当下要理解的信息，同时留下能认出来的入口，而不是让老师记住图标或在多层菜单中寻找核心功能。[[22]](https://www.nngroup.com/articles/progressive-disclosure/?lm=checkboxes-vs-radio-buttons&pt=article) [[23]](https://design-system.service.gov.uk/patterns/complete-multiple-tasks/) [[24]](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html)

Carbon 的空状态指南区分首次没有数据、操作后没有结果、错误等不同情境，并强调可执行的下一步。NN/g 对新手教程的建议则倾向按需、可关闭且可再次找到的帮助，而不是一进门就强制看完长教程。因此，本方案不用大面积 setup dashboard 替换既定的对话首页，也不让新老师先完成五屏导览才可使用。[[25]](https://www.carbondesignsystem.com/building-blocks/core/patterns/empty-states) [[26]](https://www.nngroup.com/articles/onboarding-tutorials)

## Analysis｜推荐的具体改法

以下均为待审批设计建议，不是已实现效果，也不是要求删除现有功能。

### A. 主导航：保留四个教学入口，收起技术和账号杂项

保留 **Workspace / Student questions / Files / Handout** 四个教学入口。Privacy 仍可从清楚标注的账户/帮助入口或页脚访问，不删掉页面，也不修改学生导航。保留 Files 的独立主导航，不塞回 Workspace；也不把 Files 与 Handout 强行合并成一张巨大的管理页。

正常在线时不再常驻一长排 Server connected、数据模式、角色标签和退出按钮。账号、改密码、退出集中到账号菜单；Offline Demo 放进明确命名的帮助/演示入口。真正进入演示、离线或故障回退时，必须持续清楚标明，不能为了干净而隐藏“这不是真实课堂数据”。故障恢复入口同样保留。

### B. Workspace：一眼看出这是老师的教学助手

保留 chat-first：一个清晰标题、一句用途说明、两个完整问题示例和输入框。数据来源和时间范围用一行摘要展示，点开后修改；结果仍保留生成时的数据范围，不能被后来切换的筛选重新标注。

把 Weekly report、Recitation、Quiz 收到可辨认的 **Teaching tools** 入口，展开一层就能看到三个完整名称，不再作为五个同级大页签挤在首屏。工具仍有独立内容区和可收藏的旧链接，不删除功能，也不让常用动作埋进三级菜单。Class update 从分析工具组移到 Handout 的课程发布上下文；原入口保留兼容跳转。

首次没有可分析证据时，明确说“目前没有学生授权分享的内容”，给出合理下一步；不显示假数字，不以无数据推断没有学习困难，也不自动改用演示数据。查看老师本人私有 tutor topics 的入口保留在账户相关位置，不与学生学情分析混淆。

### C. Files：每行先告诉老师状态与下一步

Files 顶部只保留页面标题、搜索和一个明显的 Add file。教学类别继续默认折叠；搜索继续自动揭示匹配项；Requirements 和 How publishing works 保持按需浮层，不重新撑开整个页面。

普通资源行只强调标题、当前真实状态和下一步动作。低频的 Details、Replace original、Version history、Remove 放进带文字的 More 菜单；点击标题可以查看资料。**Edit content 不能因简化再次消失**：已发布且支持编辑的文件仍直接提供该入口；如果已有编辑草稿，显示 Continue editing，避免创建重复草稿。

| 资源的实际状态 | 行内状态/主要动作建议 | 额外信息怎么处理 |
|---|---|---|
| 字节尚未传完或上传中断 | Uploading / Upload incomplete | 给真实进度或重试，不假装是可用草稿 |
| 已上传、尚未准备阅读版本 | Ready to prepare → Prepare reading view | 索引术语留在详情中 |
| 正在处理 | Preparing，显示真实进度 | 不自动重复触发处理；可查看错误详情 |
| 等待人工审核 | Needs review → Review & edit | 进入现有全屏文件审核界面 |
| 审核完成、未发布 | Ready to publish → Publish file | 明确发布后的学生可见范围 |
| 已发布 | Published → Edit content | 原文件、替换、历史和移除按需查看 |
| 已发布且有编辑草稿 | Published · Draft changes → Continue editing | 明确学生仍看旧版，直至重新发布 |

这是一套教师可理解的状态映射，不是删掉内部状态。失败原因、审核缺项、并发冲突和恢复动作仍要准确保留。按钮随状态变化时，按钮文字和邻近说明必须让下一步可预测，不用无名图标代替。

发布流程按 **Upload → Prepare & review → Publish** 三个阶段呈现，而不是承诺三次点击完成。沿用现有解析启动和费用边界，不默认新增付费 AI 调用；不绕过人工审核。发布成功后提供 **Add to Handout** 的上下文衔接，但该操作只进入课程页面草稿，不偷偷发布整个 Handout。

必须明确：**文件发布后可从现有课程资源入口访问；尚未放进 Handout 不代表它仍是私密草稿。** Files 的发布确认说明文件可见性，Handout 的发布确认说明课程页面变更，不能用同一句笼统的 Publish 掩盖两个结果。

可见范围的文案必须以现有服务端授权为准；本次不新增选课名单验证或班级隔离，不能仅因界面像 LMS 就暗示系统已经验证了所有人的选课身份。

### D. Handout：保持页内编辑，像维护课程页面而不是填写管理表

保留刚恢复的正常导航、页内编辑、圆角工具栏和学生视图切换。课程标题、章节和资料列表是主体；编辑状态才出现拖动、添加、设置等结构工具。默认以清楚的 Add section 和章节内的 Add content 开始，更复杂的内容类型在就近菜单中选择，不一开始同时铺开所有类型、元数据和布局说明。

Save draft 与 Publish page changes 仍然分开。Student view 必须标明展示的是当前已发布版本；切换预览不能清空未保存内容。公告入口在课程页面上下文中以 Post update 出现，链接插入等辅助控件在需要时展开，公告仍通过原有共享发布机制提供给学生，不变成聊天消息或浏览器本地预览。

Files 负责文件与阅读内容；Handout 决定课程页面的章节、顺序和展示。编辑 Handout 不能修改 PDF 原件，移除页面中的引用也不等于删除文件。内置资源的保护、不可变历史版本和引用绑定全部保留。

### E. Student questions：减少干扰，突出阅读与回复

不重做当前列表—详情结构。保留有文字的 All / Unanswered 等真正有数据支撑的筛选，让老师打开问题后立即看到原问题、回复区和 Reply。若现有数据不足以准确给出“未回复”或未读计数，先补足所需数据能力或不显示该数字，不能拿当前页数量冒充全班待办。

重复的账号卡片和权限说明不占据问题区的主要空间；教师身份在真实回复处清楚标注。发送前保留一句明确的课程内可见性说明。公开问答、课程公告和私密 AI 对话继续分开，老师不会因为新的入口组织而获得学生原始私密聊天记录。

### F. 视觉标准：更有秩序，不是更小、更淡或更空

保留 CourseBound 的深绿和暖白，不做无依据的品牌重置。减少重复套卡、纸张网格背景、装饰性徽章和十像素的大写状态字；页面只保留一个主要标题层级，课程标题可继续使用现有衬线风格，操作与正文使用易读字体。

建议正文以 14–16px 为主、辅助文字不轻易低于 12px；主要操作有足够点击面积、焦点状态和文字标签。正常状态采用中性文字或低对比底色，橙色只用于确实需要关注的内容；危险动作明确标识但不常驻占据每行。以上是本项目拟采用的视觉规则，不声称是所有参考产品的共同标准，也不以缩小字体或隐藏按钮达成所谓高级感。

### G. 首次使用：在真正需要时给一句能执行的指导

不强制五步教程，也不把所有功能变成欢迎页卡片。Files 空状态解释“这里管理课程文件”并给 Add file；Handout 空状态解释“这里编排学生看到的课程页面”并给 Add section；问题区为空则说明尚无公开问题，而不是显示一个失效的回复按钮。

上传、准备、审核、发布各阶段都提供当前状态和下一步。帮助能关闭，也能从固定入口找回；选择不阅读帮助不应阻止完成正常任务。已有课程内容的老师不被强行拉回新手设置流程。

## Limitations｜证据边界与尚未验证的部分

这不是逐个登录十三个平台后的交互评测。产品描述来自保存的官方操作文档和大学教学指南；视觉建议属于针对 CourseBound 的设计判断。厂商说明能够验证它描述的功能，但不能证明我们的用户会因此更快；大学指南、设计系统和经典 UX 原则也不是 CourseBound 的对照实验。

来源登记统一使用 Tier 1（标准/机构指南）、Tier 2（专业 UX 指导）、Tier 3（产品或厂商设计文档）；它不是给产品排名。大学操作指南并不等同于同行评审研究。单产品具体操作主要依靠其一手文档，未虚构三方独立验证；跨产品结论与建议分别说明。

Thinkific 新编辑器有 beta 限制，Moodle 会因部署而异，Discourse 和部分经典 UX 指南较旧。没有日期的页面不猜测发布日期；抓取日期不当成发布时间。Ghost 的所读文档未证实最终发布确认框，不能据此说所有竞品都有它。近期更新搜索只用于避免明显过时，未把无关的新 AI、API 或商业功能加入改版。

“更高级”、新教师任务顺序、工具菜单是否足够显眼，以及以下时间目标，都需要真实目标教师验证；本轮没有已测完成率。

## Recommendations｜审批范围、顺序与验收

推荐批准**一次完整但分阶段交付的老师端简化**，而不是整体换导航或删除能力：

| 优先级 | 实施内容 | 可检查的结果 |
|---|---|---|
| P0 | 老师头部降噪、Workspace 主次、Files 状态与动作收敛 | 老师无需先理解工具全貌，就能找到下一步 |
| P1 | Files → Handout 衔接、页内内容添加、公告入口和问题区清理 | 常用任务连贯，发布对象与学生可见性清楚 |
| P2 | 空状态、按需帮助、只读演示同步、首次使用验证 | 新手不依赖口头讲解；示例与真实结构不再矛盾 |

第一轮不改变学生导航，不重做数据库和权限模型，不引入 LMS、课程商城、课程复制、多租户或强制 setup。只有为准确呈现选定状态所必需的最小数据支持才进入实施；超出该边界需另行审批。旧入口和深链接保留兼容，迭代可按页面恢复，不做整项目回退。

功能验收覆盖：已发布文件能继续编辑；人工审核不能绕过；草稿不影响在线版；历史引用不重绑；切换视图不丢未保存内容；冲突和失败有恢复路径；演示/回退不可冒充真实结果；所有保留功能有可发现的入口。不能只用“按钮更少”作为验收。

建议邀请 3–5 位此前没用过的老师，在不讲解的情况下完成四个任务：找到并开始上传一份资料；检查其发布对象并完成安全审核/发布；调整 Handout 后辨别草稿和学生已发布页；找到一条公开问题并回复。另让他们找到周报和 Quiz，检查二级入口是否过深。

拟议测试目标为：核心入口能在 30 秒左右找到；非处理等待的操作不依赖技术术语解释；所有试用者能正确说出草稿与学生可见版本的区别；不出现误发布或私密/公开混淆。它们是目标，不是承诺；先记录基线，再比较改版。若暂时没有真实教师参与，先交互走查并如实标记“未做用户测试”，不能用自动化通过代替上手验证。

**本次审批的核心决策：先保留现有功能和四个教学入口，只重新安排层级、动作与文案，并统一视觉。** 不建议现在就合并 Files/Handout、把老师首页改成指标大屏，或再次把 Handout 改为全屏。

## Sources

1. [Add materials to the Classwork page - Computer - Classroom  Help](https://support.google.com/edu/classroom/answer/9123621?hl=en&ref_topic=11599384&co=GENIE.Platform%3DDesktop) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
2. [Organizing Your Course – Canvas Info @ Penn](https://infocanvas.upenn.edu/instructors/organizing-your-course) — 发布/更新：未注明或未独立核实；Tier 1；抓取：2026-12-01。
3. [Ed Discussion for Faculty | Wharton Knowledge Base](https://support.wharton.upenn.edu/help/ed-discussion-for-faculty) — 发布/更新：2026-11-19 (updated)；Tier 1；抓取：2026-12-01。
4. [Piazza Guide for Instructors - EdTech](https://education.med.ubc.ca/technology-resources/education-tools/piazza-guide-for-instructors) — 发布/更新：未注明或未独立核实；Tier 1；抓取：2026-12-01。
5. [Publishing and scheduling](https://ghost.org/help/publishing-content) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
6. [Share your Notion pages | Notion Help](https://www.notion.com/help/share-your-work) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
7. [User Interface – Block Editor Handbook | Developer.WordPress.org](https://developer.wordpress.org/block-editor/explanations/user-interface) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
8. [Add topics to the Classwork page - Computer - Classroom  Help](https://support.google.com/edu/classroom/answer/9093681?co=GENIE.Platform%3DDesktop&hl=en) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
9. [Mapping Your Course with Modules – CDIL Digital Learning Design Toolkit](https://cdil.bc.edu/resources/canvas/canvas-design/module-design-creating-a-course-roadmap) — 发布/更新：未注明或未独立核实；Tier 1；抓取：2026-12-01。
10. [Structuring and editing your course](https://warwick.ac.uk/services/digitallearning/support/guides/moodle-guides/mdl-51/) — 发布/更新：未注明或未独立核实；Tier 1；抓取：2026-12-01。
11. [How to Add Content and Configure Your Course in the New Course Builder – Thinkific](https://support.thinkific.com/hc/en-us/articles/37783573725463-How-to-Add-Content-and-Configure-Your-Course-in-the-New-Course-Builder) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
12. [Sections and Lessons | Teachable Help Center](https://support.teachable.com/en/articles/11682453-sections-and-lessons) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
13. [Creating an online course | Podia Help Center](https://help.podia.com/en/articles/11370361-creating-an-online-course) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
14. [Preview Your School and Products | Teachable Help Center](https://support.teachable.com/en/articles/11682499-preview-your-school-and-products) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
15. [OLCreate: Quick-start guide | Planning your course | OLCreate](https://www.open.edu/openlearncreate/mod/book/view.php?chapterid=37083&id=234459) — 发布/更新：未注明或未独立核实；Tier 1；抓取：2026-12-01。
16. [Navigating Circle on desktop | Circle Knowledge Base](https://help.circle.so/p/basics/getting-started/navigating-circle-on-desktop?locale=en) — 发布/更新：2026-09 (updated)；Tier 3；抓取：2026-12-01。
17. [Understanding Discourse for new users - Documentation / Using Discourse - Discourse Meta](https://meta.discourse.org/t/understanding-discourse-for-new-users/96331?tl=en) — 发布/更新：2018-09-07 (original; later edits)；Tier 3；抓取：2026-12-01。
18. [Preparing posts for publishing](https://ghost.org/help/post-settings) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
19. [Understanding Notion’s sharing settings](https://www.notion.com/help/guides/understanding-notions-sharing-settings) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
20. [WordPress Block Editor | Documentation](https://wordpress.org/documentation/article/wordpress-block-editor/) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
21. [How do I publish or unpublish a module as an instructor? - Instructure Community](https://community.instructure.com/en/en/kb/articles/660890-how-do-i-publish-or-unpublish-a-module-as-an-instructor) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
22. [Progressive Disclosure - NN/G](https://www.nngroup.com/articles/progressive-disclosure/?lm=checkboxes-vs-radio-buttons&pt=article) — 发布/更新：2006-12-03；Tier 2；抓取：2026-12-01。
23. [Complete multiple tasks – GOV.UK Design System](https://design-system.service.gov.uk/patterns/complete-multiple-tasks/) — 发布/更新：未注明或未独立核实；Tier 1；抓取：2026-12-01。
24. [Understanding Success Criterion 3.3.2: Labels or Instructions | WAI | W3C](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html) — 发布/更新：未注明或未独立核实；Tier 1；抓取：2026-12-01。
25. [Empty states | Carbon Design System](https://www.carbondesignsystem.com/building-blocks/core/patterns/empty-states) — 发布/更新：未注明或未独立核实；Tier 3；抓取：2026-12-01。
26. [Onboarding Tutorials vs. Contextual Help - NN/G](https://www.nngroup.com/articles/onboarding-tutorials) — 发布/更新：未注明或未独立核实；Tier 2；抓取：2026-12-01。

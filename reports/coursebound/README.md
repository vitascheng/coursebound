# CourseBound — Final Presentation Package

English materials for a **15-minute presentation: 13 minutes of explanation plus a two-minute demonstration**. The 14-slide presentation follows the team's requested communication-centered revision.

## Current positioning and file status

CourseBound is intended to help students who hesitate to approach teachers express their questions, confusion and ideas. Its interaction model is intended across subjects; MATH 128 is the current prototype, not a claim of tested multi-course readiness.

This refreshed package includes the communication-centered **PPTX/PDF deck, companion PDFs, English script, editable Word templates and reporting sources**. Use this package instead of downloads made before the positioning change. The approved-outline filename is retained as the active editorial source; the requested revision does not imply a separate word-for-word approval of every new sentence.

## Start here

1. Review the online **CourseBound — Final Project Presentation** artifact and its updated English notes.
2. Review `speaker-script.md`, `production-plan.md` and `prototype-guide.md` for the revised narrative.
3. Use the PPTX/PDF deck and the separate English PDF/Word cue sheets in this refreshed package. The PPTX export does not embed the spoken script in its note placeholders.
4. Confirm prototype access before a live demo; an external reviewer may not be able to open a development preview.
5. Use `rehearsal-and-submission.md` for the unchanged timing budget, optional speaking split and rubric coverage.

The online editable slides artifact is **CourseBound — Final Project Presentation** in this workspace. Reporting sources are kept separately from the unchanged CourseBound product.

## Submission components

| Component | File |
| --- | --- |
| Project Production Plan | `CourseBound_Production-Plan.pdf` |
| Functional prototype access and demo | `CourseBound_Prototype-Guide.pdf` and the existing running CourseBound app |
| Promotional/marketing material | `CourseBound_Product-Overview.pdf`, a standalone one-page product overview |
| Presentation deck | `CourseBound-Final-Presentation.pptx` and `.pdf` |
| English script | `CourseBound_English-Speaker-Script.pdf` and `.docx` |
| Ray's weekly reflections | `Ray-Zhu_Weekly-Reflection_Template.docx` |
| Vitas's weekly reflections | `Vitas-Cheng_Weekly-Reflection_Template.docx` |
| Shared reflection prompts | `CourseBound_Weekly-Reflection-Template.pdf` |
| Claim/evidence boundaries | `CourseBound_Evidence-Index.pdf` |

## Archive layout

- **presentation/** — the PPTX and PDF exports.
- **documents/** — the plan, prototype guide, marketing one-pager, cue sheets, evidence index and rehearsal checklist.
- **editable/** — Word script and individual Word reflection templates.
- **sources/** — approved outline and editable Markdown reporting sources; standalone HTML source for the one-pager.
- **screenshots/** — actual public prototype screenshots used in the presentation.

## Team inputs still needed

The weekly reflections are **templates, not completed individual submissions**. Each member must supply their real weekly experiences and evidence. The team also needs to confirm the deadline/special submission rules and arrange evaluator access to the prototype. No active published production URL was available during preparation; the guide explains the development preview.

## Evidence and safety

- The Production Plan is a labelled retrospective summary plus proposed future validation, not an invented original schedule.
- The 13 API plus 4 cache/UI-safety checks are a **recorded targeted application run**, not a new test run or a claim that all project checks pass.
- The unresolved full-workspace QA import issue remains disclosed.
- The instructor-preview image is visibly fictional and read-only. No private learner chats or account identifiers are included.
- No user-study sample, learning-gain percentage, cost measurement or weekly experience was invented.
- Easier expression, preserved student meaning and better teacher understanding are proposed evaluation goals, not measured effects. Other courses require adaptation and validation.
- Live demo narration describes the intended flow. Presenters must inspect and describe the actual output, including insufficient-evidence responses.
- Existing application features, account roles, data and publishing state were not changed by this reporting task.

## Rebuilding reporting documents

In the original workspace, `python reports/coursebound/build_documents.py --sources-only` updates only reporting Markdown/HTML sources, leaving earlier binary downloads untouched. When refreshed files are requested, the command without that flag regenerates companion PDFs and Word files using the installed Chromium and Python standard library. Slide exports are separate. Neither command changes the prototype, database or account permissions.

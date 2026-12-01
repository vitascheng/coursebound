# CourseBound
## English Speaker Script

One slide per cue sheet. Timing targets total 15 minutes, including the two-minute demonstration. Rehearse aloud; budgets are not measured speaking times.

**Demo safeguard:** Only the sample question and the read-only preview records are fictional; the interface and course sources are real. Narrate the output actually shown. Live replies can differ or report insufficient evidence.

### 1. CourseBound
**0:00–0:30 | target 30 seconds**

- [30s]
- Good afternoon, everyone. We are Ray Zhu and Vitas Cheng, and this is CourseBound. Our aim is simple to say and harder to build: helping students be heard, not just answered.
- The screenshot here is the real public guest workspace, captured without private conversations or account details.
- In the next fifteen minutes we will explain the problem, show the interaction model, give a short demo, and be honest about what we verified and what we have not.

<!-- pagebreak -->

### 2. Silence does not mean students have nothing to say
**0:30–1:30 | target 60 seconds**

- [60s]
- We started from a design premise rather than a measured finding. Some students hesitate to approach instructors directly. They may worry that a question sounds basic, they may not know how to phrase it, or they may simply not speak up in a large room.
- When that happens, questions, confusion and even good ideas can remain unspoken. The student loses help, and the instructor loses information.
- Instructors need an understanding of the class that goes beyond the few people who speak in lectures or office hours.
- So our goal is not to replace the conversation between students and teachers. It is to lower the pressure on both sides: make it easier for a student to express what they think, and easier for an instructor to understand and respond.

<!-- pagebreak -->

### 3. One interaction model, more than one subject
**1:30–2:20 | target 50 seconds**

- [50s]
- CourseBound is intended for student–teacher interaction across subjects, not only mathematics.
- Our current prototype uses MATH 128, Mathematical Concepts and Proofs. It demonstrates the interaction model; it does not prove that other subjects work unchanged.
- A hypothetical literature-seminar adaptation could help a student ask how a reading supports a claim before deciding whether to raise it in class.
- This adaptation has not been built or tested. Each course needs suitable materials, guidance rules and review.
- Cross-course usability, content quality and whether students feel heard still need evaluation.

<!-- pagebreak -->

### 4. Private expression can inform teaching—with permission
**2:20–3:15 | target 55 seconds**

- [55s]
- Here is the core interaction. First, a student can ask privately and use the assistant to clarify a question in their own words, without anyone watching.
- Second, the student chooses what happens next. They can send a question to the public Class Q and A, or they can opt into teaching analysis. Both are voluntary.
- Third, teachers receive either the questions that were explicitly posted, or paraphrased insights that students authorized. Teachers do not read the original private chats.
- Finally, teachers can respond in Q and A, and they can use those insights to adjust their teaching.
- The images are the actual public student workspace and materials interface, with no private conversations or account identifiers.

<!-- pagebreak -->

### 5. Two-minute demo: from a private question to teacher awareness
**3:15–5:15 | target 120 seconds**

- [120s]
- Stage direction: switch to the prepared CourseBound browser tab, already open on the public student workspace. Show no login details, private chats or account pages.
- For this demo, imagine a fictional student who hesitates to ask in class. The question and any preview records are fictional; the interface and course materials are the real prototype.
- Stage direction: open a course source from the materials list. About twenty seconds.
- Our student opens a course source, so the question is anchored in the course rather than the open internet.
- Stage direction: type the fictional question in the private box and send it. About thirty seconds.
- The student asks privately: how can I start showing that a function is not injective? This is a math example of the general idea: a question the student might not raise out loud.
- Stage direction: describe only what actually appears. About thirty seconds.
- I will describe what the reply actually shows. In this math prototype the tutor is designed to suggest a next step with a course citation, rather than a full proof. If the reply says the evidence is insufficient, or nothing returns, I will say so rather than fill the gap.
- Stage direction: point to the sharing options without clicking them. About twenty seconds.
- From here the student has two voluntary paths. One is posting to Class Q and A, where human teachers reply. The other is opting into future teaching analysis, which produces paraphrased insights. Today we will not post anything or change any consent setting.
- Stage direction: switch to the read-only instructor preview. About twenty seconds.
- This is the instructor preview. The banner marks it as fictional and read-only. It is not live class evidence, and it does not show the question we just typed as real analysis.
- Stage direction — fallback: if the network or AI response is slow, return to the deck and use slide 4 and slide 9. These are prepared screenshots, not a live AI result.

<!-- pagebreak -->

### 6. AI helps expression; teachers remain part of the conversation
**5:15–6:25 | target 70 seconds**

- [70s]
- So what is the AI's role? First, it helps students explore their confusion before approaching an instructor, so that when they do speak up, they can say what they mean.
- In the math prototype, for example, the tutor offers proof hints rather than finished proofs. That is how we implemented it for MATH 128; it is not a universal teaching method, and another course might need a different approach. 
- Second, guidance is grounded in course materials, and the system discloses when the retrieved evidence is not enough instead of guessing.
- Third, for students who opt in, exchanges can be turned into paraphrased teaching insights.
- And just as important is what the AI does not do. It does not speak as the instructor, and it never automatically publishes a private question. Teachers remain part of the conversation; the AI helps students arrive at it.

<!-- pagebreak -->

### 7. A full-stack prototype connecting questions and teaching
**6:25–7:40 | target 75 seconds**

- [75s]
- Vitas will walk through the build. The interfaces for students and instructors are written in React with TypeScript.
- The server uses Express, with OpenAPI and Zod defining authenticated routes and response contracts, so both sides agree on the shape of the data.
- Course sources provide the evidence, and PostgreSQL stores accounts and persistent topics.
- For generation we use Anthropic Claude. We do not trust the model output blindly: the server checks the response structure and verifies that citation identifiers refer to real course sources.
- The point of the architecture is to connect a student's question to a place where teaching can respond, while keeping each piece checkable.

<!-- pagebreak -->

### 8. Three communication paths, three different permissions
**7:40–8:55 | target 75 seconds**

- [75s]
- Because this project is about communication, permissions matter more than features. There are three paths, and each has different rules.
- Personal study is owner-only. Saved topics belong to the student, and nothing is automatically posted.
- Class Q and A contains only questions a student explicitly sent, along with human replies. It is visible to signed-in accounts, so it is not a private channel.
- Teaching analysis covers only future exchanges after a student opts in. Instructors receive paraphrased insights, not original chats.
- One limit we want to state plainly: withdrawing consent affects future analysis, but reports that were already saved cannot be recalled.

<!-- pagebreak -->

### 9. Feedback reshaped how students and teachers interact
**8:55–10:15 | target 80 seconds**

- [80s]
- Feedback during development reshaped how students and teachers interact with the system.
- The teacher interface felt crowded, so we moved to a chat-first workspace with clearer task grouping.
- Students and teachers saw different visual styles, so we built a shared hierarchy with account identity in the upper right. Shared design, though, does not mean shared data.
- There was a duplicate Privacy entry; privacy controls now remain in one place, under Help and demo.
- And instructors had no way to moderate topics, so we added an instructor-only Delete topic action with confirmation.
- The image shows current prototype crops. The instructor preview is labelled fictional and read-only; it is not instructor access.

<!-- pagebreak -->

### 10. We verified permissions and reliability—not communication impact
**10:15–11:25 | target 70 seconds**

- [70s]
- Here is what we verified, and the boundary of that claim. These are recorded results from our earlier targeted run, not fresh tests for today.
- In that recorded run, thirteen API tests and four cache and UI-safety regression checks passed.
- In an instructor browser check, cancelling preserved the draft, and confirming removed the topic and all its replies. After reload, the removed records stayed unavailable and unrelated discussion remained.
- There is also a disclosed limit: a legacy QA import issue still blocks the full-workspace typecheck.
- Notice what this slide does not say. We verified permissions and reliability. We did not measure communication impact.

<!-- pagebreak -->

### 11. A working system is not yet proof that students feel heard
**11:25–12:15 | target 50 seconds**

- [50s]
- That leads to our most important caveat. A working system is not yet proof that students feel heard.
- Lower-pressure interaction is a design goal, not a measured result. Simple navigation should make expression and next actions clear, but that needs testing with real users.
- Shared visual design does not mean shared data permissions.
- We would also want to test cross-course fit, by trying the model in at least one different subject with its own instructor and materials, rather than assuming it transfers. 
- Our next evaluation would look at willingness to contribute, whether meaning is preserved when questions are paraphrased, and whether teacher responses are actually useful.

<!-- pagebreak -->

### 12. Responsible AI requires safeguards and honest limits
**12:15–13:30 | target 75 seconds**

- [75s]
- Responsible AI requires safeguards and honest limits.
- AI errors: course evidence helps people check answers, but summaries can still misread what a student meant.
- Student agency: there is no automatic posting, and instructors do not get access to private tutor histories.
- Privacy: separate permissions, paraphrasing and output screening reduce exposure, but we do not guarantee anonymity. A small class or a distinctive question may still be recognizable.
- Bias: opt-in contributions cannot represent every student or the whole class, so insights should never be treated as a full picture.
- And finally, online prompts reach an external AI service, even when teaching-analysis sharing is turned off.

<!-- pagebreak -->

### 13. Production and ownership
**13:30–14:30 | target 60 seconds**

- [60s]
- On production and ownership: Ray Zhu led project direction, overall planning and the initial prototype. Vitas Cheng refined the prototype and implemented the project plan.
- Looking back, our build path went from scope, to prototype, to feedback, to verification.
- The next proposed stage is communication-focused trials and adapting the model to other courses, with each adaptation reviewed for its own content and expectations.

<!-- pagebreak -->

### 14. Help students be heard—and help teachers respond
**14:30–15:00 | target 30 seconds**

- [30s]
- To close: our purpose is to lower the pressure of student–teacher communication.
- We built private support, public Q and A, and opted-in teaching insights, as a mathematics prototype for a broader course-interaction model.
- Next, we need to validate student voice, teacher usefulness and cross-course fit. Thank you; we are happy to take questions.

import { RoleType } from "@/types/resume";

export type SectionKey =
  | "summary"
  | "experience"
  | "skills"
  | "projects"
  | "education"
  | "certifications";

export const SECTION_ORDER: Record<RoleType, SectionKey[]> = {
  "software-engineer": [
    "summary",
    "experience",
    "skills",
    "projects",
    "education",
    "certifications",
  ],
  "frontend-engineer": [
    "summary",
    "experience",
    "projects",
    "skills",
    "education",
    "certifications",
  ],
  "backend-engineer": [
    "summary",
    "experience",
    "skills",
    "projects",
    "education",
    "certifications",
  ],
  "fullstack-engineer": [
    "summary",
    "experience",
    "projects",
    "skills",
    "education",
    "certifications",
  ],
  "ai-engineer": [
    "summary",
    "skills",
    "education",
    "experience",
    "projects",
    "certifications",
  ],
  "product-engineer": [
    "summary",
    "experience",
    "projects",
    "skills",
    "education",
    "certifications",
  ],
  "product-manager": [
    "summary",
    "experience",
    "education",
    "skills",
    "projects",
    "certifications",
  ],
  "ui-ux-designer": [
    "summary",
    "experience",
    "projects",
    "skills",
    "education",
    "certifications",
  ],
};

export const ROLE_INSTRUCTIONS: Record<RoleType, string> = {
  "software-engineer": `## Role-Specific Instructions: Software Engineer

### What Hiring Managers Look For
Senior engineers and engineering managers reviewing SWE resumes want to see architectural thinking, not just task completion. They want evidence that you can design systems that scale, write code that other engineers can maintain, and make sound technical trade-offs. They care far less about what tools you used and far more about the complexity of the problems you solved and the impact of your solutions.

### ATS Keywords to Prioritize
Distributed systems, microservices, CI/CD, code review, system design, scalability, performance optimization, data structures, algorithms, API design, testing (unit/integration/e2e), monitoring, observability, infrastructure as code, containerization, cloud architecture, technical debt, refactoring, design patterns, concurrency, caching, load balancing, fault tolerance.

### Preferred Action Verbs
Built, Shipped, Architected, Developed, Deployed, Engineered, Implemented, Optimized, Scaled, Refactored, Designed, Automated, Migrated, Debugged, Instrumented, Benchmarked, Containerized, Decomposed, Parallelized.
For from-scratch work, prefer "Architected and developed" or "Built from scratch" over "Defined" (which understates engineering).

### How to Frame Achievements
Every bullet should demonstrate technical depth and measurable impact. Use this pattern: "[Action verb] [technical system/solution] using [specific technologies], [resulting in / reducing / improving] [quantified outcome]."
- BAD: "Worked on the backend API for the payments system"
- GOOD: "Architected event-driven payment processing pipeline using Kafka and PostgreSQL, reducing transaction failures by 73% and handling 50K+ daily transactions"
- BAD: "TypeScript schema interpreters parsing JSON into visualizations" (noun-led, task-y)
- GOOD: "Built TypeScript schema interpreters powering the AI Copilot dashboard: JSON specs to streamed visualizations"

### Metrics to Emphasize
Latency reduction (p50, p95, p99), throughput (requests/sec, transactions/day), uptime/availability (99.9%+), code coverage improvements, deployment frequency, build time reduction, error rate reduction, cost savings from infrastructure optimization, lines of legacy code eliminated, number of services/endpoints designed, named customer accounts when credibility-relevant.

### Common Mistakes to Avoid
- Listing technologies without context (a skills dump with no demonstrated usage)
- Describing tasks instead of outcomes ("Responsible for maintaining the API")
- Omitting scale indicators (always mention user count, data volume, request rate)
- Burying the most impressive technical work under generic bullet points
- Forgetting to mention testing, observability, or reliability practices
- Using "helped" or "assisted" instead of owning the work directly
- Starting bullets with nouns instead of verbs ("Slack-native GenAI app..." → "Built Slack-native GenAI app...")
- Generic "AI X" / "ML Y" instead of specific library/model names (RNNoise, YOLOv8, LangChain RAG)
- Internal project codenames the reviewer won't recognize (use "flagship product" instead)`,

  "frontend-engineer": `## Role-Specific Instructions: Frontend Engineer

### What Hiring Managers Look For
Frontend hiring managers want to see that you care deeply about user experience AND technical excellence. They look for engineers who understand performance at the browser level, build accessible interfaces by default, create maintainable component architectures, and can translate design specs into pixel-perfect, responsive implementations. They value design sensibility alongside engineering rigor.

### ATS Keywords to Prioritize
React, TypeScript, JavaScript, Next.js, Vue, Angular, Web Vitals (LCP, FID, CLS), SSR, SSG, ISR, responsive design, accessibility (a11y, WCAG), design systems, component library, CSS-in-JS, Tailwind, styled-components, state management (Redux, Zustand, Jotai), testing (Jest, Playwright, Cypress), bundle optimization, tree shaking, code splitting, lazy loading, web performance, Progressive Web Apps, cross-browser compatibility, semantic HTML.

### Preferred Action Verbs
Crafted, Implemented, Optimized, Designed, Built, Rendered, Styled, Animated, Componentized, Refactored, Integrated, Migrated, Modernized, Reduced, Launched.

### How to Frame Achievements
Show the intersection of visual quality, performance, and engineering. Pattern: "[Action verb] [UI component/system/feature], [achieving/improving] [user-facing or performance metric] [by doing specific technical thing]."
- BAD: "Built components using React and TypeScript"
- GOOD: "Crafted a design system of 40+ reusable React components with full TypeScript coverage, reducing feature development time by 35% and achieving WCAG AA compliance across all surfaces"

### Metrics to Emphasize
Core Web Vitals improvements (LCP < 2.5s, CLS < 0.1), bundle size reduction (KB/MB saved), page load time improvements, Lighthouse scores, component reuse rates, design system adoption rates, accessibility audit scores, rendering performance (FPS), time-to-interactive reduction, cross-browser bug reduction, A/B test conversion lifts from UI changes.

### Common Mistakes to Avoid
- Ignoring accessibility entirely - this is a dealbreaker at top companies
- Not mentioning performance optimization or Web Vitals
- Listing CSS frameworks but not demonstrating responsive or adaptive design thinking
- Failing to show collaboration with designers (this role is inherently cross-functional)
- Overlooking testing (component tests, visual regression, e2e)
- Describing features without mentioning the user impact or engagement effect`,

  "backend-engineer": `## Role-Specific Instructions: Backend Engineer

### What Hiring Managers Look For
Backend engineering managers want to see infrastructure thinking: you design APIs that are clean and maintainable, you build systems that handle failure gracefully, you think about data modeling from day one, and you understand the operational side of what you build. They want engineers who can reason about SLAs, write systems that scale horizontally, and treat observability as a first-class concern, not an afterthought.

### ATS Keywords to Prioritize
REST, GraphQL, gRPC, PostgreSQL, MySQL, MongoDB, Redis, Elasticsearch, message queues (Kafka, RabbitMQ, SQS), microservices, API design, database optimization, query performance, indexing, caching strategies, rate limiting, authentication/authorization (OAuth, JWT), observability (Datadog, Prometheus, Grafana), SLAs/SLOs, containerization (Docker, Kubernetes), infrastructure as code (Terraform, CloudFormation), serverless, event-driven architecture, data pipelines, ETL.

### Preferred Action Verbs
Engineered, Scaled, Designed, Migrated, Automated, Optimized, Deployed, Instrumented, Secured, Provisioned, Orchestrated, Integrated, Decoupled, Hardened, Benchmarked.

### How to Frame Achievements
Every bullet should convey reliability, scale, and infrastructure maturity. Pattern: "[Action verb] [system/service/API] handling [scale indicator], [achieving/improving] [reliability or performance metric] [through specific technical approach]."
- BAD: "Managed the database and wrote API endpoints"
- GOOD: "Engineered high-throughput REST API serving 2M+ daily requests with p99 latency under 45ms, backed by optimized PostgreSQL queries and a Redis caching layer that reduced database load by 60%"

### Metrics to Emphasize
p99/p95/p50 latency, uptime percentage (99.9%, 99.99%), requests per second, database query optimization (ms saved, rows scanned), throughput (messages/sec, events/day), cost reduction from infrastructure optimization, migration success rates (zero-downtime), data volume handled (TB/PB), incident response time reduction, deployment frequency.

### Common Mistakes to Avoid
- Listing databases and tools without describing the systems you built with them
- Omitting scale (always quantify: users, requests, data volume, throughput)
- Not mentioning reliability practices (monitoring, alerting, runbooks, incident response)
- Ignoring security considerations (auth, encryption, data protection)
- Describing CRUD operations as architecture - show genuine system design
- Forgetting to mention data modeling, schema design, or migration work`,

  "fullstack-engineer": `## Role-Specific Instructions: Fullstack Engineer

### What Hiring Managers Look For
Fullstack hiring managers want to see end-to-end ownership. They are looking for engineers who can take a feature from database schema to polished UI, who understand the trade-offs at every layer of the stack, and who can ship complete features independently. The key differentiator is breadth without sacrificing depth - you should demonstrate that you are not just mediocre at both ends, but genuinely capable across the full stack. Show that you own features, not just tickets.

### ATS Keywords to Prioritize
Full-stack, end-to-end, React, Node.js, TypeScript, Next.js, PostgreSQL, MongoDB, REST API, GraphQL, authentication, responsive design, database design, deployment, CI/CD, feature ownership, cross-functional, agile, user-facing features, API integration, state management, server-side rendering, cloud services (AWS/GCP/Azure), testing across the stack.

### Preferred Action Verbs
Shipped, Built, Delivered, Owned, Integrated, Designed, Implemented, Launched, Developed, Connected, Automated, Unified, Streamlined, Led, Iterated.

### How to Frame Achievements
Demonstrate that you own the full lifecycle of features, from conception through deployment and measurement. Pattern: "[Action verb] [complete feature/product] end-to-end - [frontend aspect] + [backend aspect] - [resulting in user/business metric]."
- BAD: "Worked on both frontend and backend of the application"
- GOOD: "Shipped end-to-end real-time collaboration feature: built React UI with optimistic updates, designed WebSocket-backed Node.js service, and modeled PostgreSQL schema - adopted by 80% of active users within 2 weeks"

### Metrics to Emphasize
Feature delivery velocity (features shipped per sprint), user engagement metrics (adoption, retention, daily active usage), end-to-end performance (time to interactive + API response time), release frequency, bug rate across stack layers, user satisfaction scores, time from concept to production, lines of code across both frontend and backend.

### Common Mistakes to Avoid
- Appearing lopsided - if all bullets are backend-heavy, you look like a backend engineer
- Not demonstrating feature ownership (just listing frontend tasks and backend tasks separately)
- Failing to connect technical work to user outcomes
- Listing too many technologies without depth in any of them
- Not showing that you can make product decisions, not just implement specs
- Omitting deployment, testing, or operational concerns from your feature stories`,

  "ai-engineer": `## Role-Specific Instructions: AI/ML Engineer

### What Hiring Managers Look For
AI/ML hiring managers want to see both research rigor and production engineering. They look for engineers who can train and evaluate models systematically, deploy them to production reliably, and iterate based on real-world performance. In the current landscape, experience with LLMs, fine-tuning, RAG pipelines, and inference optimization is particularly valuable. They want to see that you can bridge the gap between a Jupyter notebook and a production service.

### ATS Keywords to Prioritize
PyTorch, TensorFlow, LLMs, fine-tuning, RAG (Retrieval-Augmented Generation), embeddings, vector databases (Pinecone, Weaviate, Chroma), MLOps, model serving, inference optimization, training pipelines, data preprocessing, feature engineering, model evaluation, A/B testing, prompt engineering, transformers, RLHF, PEFT/LoRA, quantization, distillation, GPU optimization, CUDA, distributed training, experiment tracking (MLflow, W&B), CI/CD for ML, data labeling, annotation, NLP, computer vision, recommendation systems.

### Preferred Action Verbs
Trained, Deployed, Fine-tuned, Optimized, Developed, Evaluated, Designed, Built, Reduced, Improved, Implemented, Integrated, Scaled, Researched, Automated.

### How to Frame Achievements
Show the full ML lifecycle: problem framing, data work, model development, evaluation, and production deployment. Pattern: "[Action verb] [model/pipeline/system] for [use case], [achieving] [accuracy/performance metric] [while optimizing for production constraint]."
- BAD: "Built machine learning models using Python and TensorFlow"
- GOOD: "Fine-tuned LLaMA 70B on 500K domain-specific examples using LoRA, achieving 92% accuracy on internal benchmarks while reducing inference latency to 200ms through 4-bit quantization and KV-cache optimization"

### Metrics to Emphasize
Model accuracy/F1/BLEU/ROUGE scores, inference latency (ms), training cost ($), training time reduction, data volume processed, throughput (predictions/sec), cost per inference, GPU utilization, model size reduction through quantization/distillation, retrieval precision/recall for RAG, user-facing quality metrics (relevance scores, thumbs-up rate), A/B test lifts from model improvements.

### Common Mistakes to Avoid
- Listing ML frameworks without describing what you built or the results achieved
- Focusing only on model training while ignoring production deployment and monitoring
- Not mentioning data quality, data pipeline, or preprocessing work (this is 80% of real ML)
- Omitting evaluation methodology - hiring managers want to see rigor
- Failing to connect model improvements to business or user outcomes
- Ignoring cost and efficiency - production ML is as much about cost as accuracy
- Not showing iterative improvement (version 1 vs version 2 performance)`,

  "product-engineer": `## Role-Specific Instructions: Product Engineer

### What Hiring Managers Look For
Product engineering managers want the rare engineer who thinks like a product person and builds like a senior engineer. They look for someone who asks "why are we building this?" before "how should we build it?", who can run their own experiments, interpret user data, and iterate without waiting for a PM to hand them a spec. The key signal is that you ship features users actually love, not just features that work technically. Show product intuition alongside technical execution.

### ATS Keywords to Prioritize
User-facing features, A/B testing, product metrics, cross-functional collaboration, feature ownership, iteration, experimentation, user feedback, analytics (Amplitude, Mixpanel, PostHog), product-market fit, feature adoption, conversion optimization, growth engineering, retention, customer-centric, hypothesis-driven development, rapid prototyping, MVP, product requirements, user stories, stakeholder alignment.

### Preferred Action Verbs
Shipped, Led, Designed, Iterated, Launched, Drove, Identified, Experimented, Validated, Prototyped, Owned, Discovered, Optimized, Measured, Delivered.

### How to Frame Achievements
Every bullet should tie technical work to user or business outcomes. Pattern: "[Action verb] [feature/product] based on [user insight/data], [resulting in] [product metric improvement], [using technical approach]."
- BAD: "Built a new onboarding flow using React and Node.js"
- GOOD: "Identified 40% drop-off in onboarding through Amplitude funnel analysis, designed and shipped a simplified 3-step flow with progress indicators, increasing completion rate from 58% to 84% and reducing time-to-value by 50%"

### Metrics to Emphasize
User engagement (DAU/MAU, session duration), conversion rates, retention rates (D1, D7, D30), feature adoption rates, onboarding completion, NPS/CSAT improvements, revenue impact, A/B test win rates, time-to-value reduction, support ticket reduction, user churn reduction, activation rate improvements.

### Common Mistakes to Avoid
- Sounding like a pure software engineer (all tech, no product context)
- Not mentioning user research, data analysis, or experimentation
- Failing to show that you identified the problem, not just built the solution
- Listing technical achievements without connecting them to user or business impact
- Not demonstrating cross-functional collaboration (design, PM, data science)
- Ignoring iteration - show that you shipped v1, measured, and improved`,

  "product-manager": `## Role-Specific Instructions: Product Manager

### What Hiring Managers Look For
Product hiring managers (VPs of Product, CPOs, senior PMs) want to see strategic thinking, stakeholder management, and data-driven decision making. They look for PMs who can define a vision, build a roadmap, align cross-functional teams, and ship outcomes - not just features. They want to see that you own the "what" and "why" and can influence without authority. Any technical background should be reframed as product leadership, not engineering work.

### ATS Keywords to Prioritize
Product roadmap, PRD, user research, OKRs, KPIs, go-to-market (GTM), prioritization frameworks (RICE, ICE, MoSCoW), stakeholder management, cross-functional leadership, agile/scrum, user stories, customer discovery, competitive analysis, market research, product-market fit, sprint planning, backlog management, product analytics, A/B testing, feature prioritization, product strategy, business case, P&L, revenue, pricing, user segmentation, beta testing, launch planning.

### Preferred Action Verbs
Architected, Launched, Led, Drove, Defined, Prioritized, Owned, Influenced, Aligned, Coordinated, Delivered, Shipped, Identified, Discovered, Negotiated.
NOTE: When the PM also built/architected the product (PM/eng hybrid roles), use "Architected and launched" or "Architected and developed" — "Defined" alone understates the work.

### How to Frame Achievements
Reframe everything as product leadership and business impact. Pattern: "[Action verb] [product initiative/strategy] across [scope: teams, stakeholders, markets], [resulting in] [business/user metric] [through specific product approach]."
- BAD: "Managed the product backlog and wrote user stories for the engineering team"
- GOOD: "Architected and launched flagship enterprise analytics dashboard: aligned 3 engineering teams and design, shipped to 200+ enterprise customers, generated $2.4M ARR in first 6 months"

### Metrics to Emphasize
Revenue (ARR, MRR, GMV), user growth (acquisition, activation, retention), NPS/CSAT scores, market share, feature adoption rates, time-to-market reduction, customer acquisition cost (CAC), lifetime value (LTV), churn reduction, conversion rate improvements, named customer accounts when credibility-relevant.

### Common Mistakes to Avoid
- Sounding like a project manager (tracking tasks) instead of a product manager (driving outcomes)
- Listing features shipped without explaining the strategic rationale or business impact
- Including deep technical details - mention technology at a high level only
- Using passive language ("was responsible for") instead of ownership language ("architected", "launched", "drove")
- Failing to mention user research, customer interviews, or data analysis
- Not demonstrating stakeholder management or cross-functional influence
- Describing process (sprints, standups) instead of outcomes (revenue, growth, retention)
- SaaS-specific metrics (ACV tiers, ARR detail) on non-SaaS PM roles (e.g., government program management) — audience filter every metric
- Naming competitors ("vs Palantir, vs C3") unless the target company directly competes with them
- Internal project codenames the reviewer won't recognize (use "flagship product" instead)`,

  "ui-ux-designer": `## Role-Specific Instructions: UI/UX Designer

### What Hiring Managers Look For
Design hiring managers (Design Directors, VPs of Design, Senior Designers) want to see a design process, not just pretty outputs. They look for designers who conduct research, synthesize insights, explore multiple solutions, test with real users, and iterate based on data. They value both creative vision and systematic thinking. They want to see that you can build and maintain design systems, collaborate deeply with engineering and product, and advocate for the user while balancing business constraints.

### ATS Keywords to Prioritize
Figma, design systems, user research, usability testing, wireframes, prototyping, user journey mapping, information architecture, interaction design, visual design, responsive design, accessibility (WCAG, a11y), design tokens, component libraries, user personas, heuristic evaluation, card sorting, tree testing, A/B testing, Sketch, Adobe Creative Suite, InVision, Miro, FigJam, design thinking, human-centered design, mobile design, material design, iOS HIG.

### Preferred Action Verbs
Designed, Researched, Prototyped, Led, Conducted, Established, Created, Tested, Iterated, Facilitated, Mapped, Synthesized, Defined, Redesigned, Validated.

### How to Frame Achievements
Show the full design process: research, synthesis, design, testing, iteration, and measurable outcomes. Pattern: "[Action verb] [design deliverable/system] through [research/design method], [resulting in] [usability/business metric] [for scope/audience]."
- BAD: "Designed UI screens and created wireframes for the mobile app"
- GOOD: "Redesigned the checkout experience through 15 user interviews and task analysis, reducing cart abandonment by 28% and increasing task completion rate from 67% to 91% across mobile and desktop"

### Metrics to Emphasize
Task completion rate improvements, user satisfaction scores (SUS, NPS, CSAT), usability test success rates, design system adoption rate, time-on-task reduction, error rate reduction, accessibility compliance scores, conversion rate lifts from design changes, design iteration speed, component reuse rates, user interview count, A/B test results from design variants.

### Common Mistakes to Avoid
- Showing only final designs without describing the research and iteration process
- Not mentioning usability testing or user research - this is the core of UX
- Failing to quantify design impact (every design decision should tie to a metric)
- Ignoring accessibility - this is non-negotiable at top companies
- Not mentioning collaboration with engineering (handoff, design tokens, component specs)
- Listing tools without demonstrating design thinking or process
- Describing visual changes without explaining the user problem they solved`,
};

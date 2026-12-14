# LLMs and NLP in maritime logistics, and how to build and test a grounded port-congestion advisor

*Research note 04 · written 14 December 2026 · every web source accessed 14 December 2026*

**Citation key.** Each claim links to a numbered source in the [reference list](#references), for example [[P9]](https://console.groq.com/docs/deprecations). The list says how I know each one:

* **read**: I, or a fetch tool working for me, retrieved and read the page or PDF.
* **part-read**: a long page of which only part was read word for word.
* **excerpt**: only a search-engine excerpt was available. The page itself was not read, often because the site refused automated access.
* **secondary**: someone else reporting the claim.
* **vendor**: a company's own claim about itself, not independently checked.
* ⚠ marks a source older than about two years.

Figures labelled "my calculation" or "illustrative" are mine, not from a source.

## Executive summary

1. Logistics firms use LLMs mainly in three ways. They turn email and documents into records: C.H. Robinson reports 5,500 orders a day [[I12]](https://www.chrobinson.com/en-gb/about-us/newsroom/news/2025/ch-robinson-scales-fleet-of-ai-agents-past-30/). They answer questions about their own data (project44, Flexport, Kpler) [[I5]](https://techcrunch.com/2025/02/24/flexport-releases-onslaught-of-ai-tools-in-a-move-inspired-by-founder-mode/). And they summarise deterministic analytics (Windward) [[I8]](https://windward.ai/solutions/mai-expert/).
2. Almost none of this is independently verified. Vendors publish volumes and time saved but never error rates. A January 2026 survey of more than 180 firms found only 13% report measurable value from AI [[I22]](https://www.bcg.com/press/27march2026-ai-expectations-rise-in-logistics-scaled-adoption-remains-limited).
3. The credible deployments share one pattern worth copying: code computes the numbers, the LLM routes, extracts or narrates, and people handle the exceptions [[I6]](https://freightwaves.com/news/flexport-mcp-server-ai-agents-freight-booking) [[I21]](https://www.stattimes.com/technology/freightos-launches-freightos-ai-makes-india-first-market-for-pilots-1360272).
4. Groq shut down `llama-3.3-70b-versatile` and `llama-3.1-8b-instant` for free and developer accounts on 16 August 2026, yet the v2 code and the new v3 provider still default to the 70B model (section 6.6). Groq points to `openai/gpt-oss-120b` or `openai/gpt-oss-20b` instead [[P9]](https://console.groq.com/docs/deprecations).
5. Price is not the constraint. At an assumed 2,000 questions a month, Claude Haiku 5.5, gpt-6-luna, Ministral 3 8B or Groq gpt-oss-20b each cost about $3 to $4 a month, and a local model costs nothing [[P1]](https://platform.claude.com/docs/en/about-claude/pricing) [[P7]](https://console.groq.com/docs/models).
6. Build on fixed, typed tools over the dashboard's tables. Do not use text-to-SQL: the best visible BIRD score is 83.4% against 92.96% for humans, and the benchmark labels themselves are often wrong [[D2]](https://bird-bench.github.io/) [[D5]](https://arxiv.org/abs/2601.08778). Do not use RAG for numbers either.
7. Make numbers impossible to invent. The model returns claims that point at tool fields, code checks every number, port and date, and a template answers when no model is available or a check fails.
8. Two NLP tasks are worth building: matching AIS destinations to UN/LOCODE (rules, aliases, edit distance, and no answer when unsure) and parsing NWS and USCG notices. Raw GDELT news, with about 55% field accuracy, is not fit to feed the advisor [[N2]](https://arxiv.org/abs/2512.13190) [[N14]](https://www.mdpi.com/2306-5729/10/10/158).
9. For backtests, archive NWS alerts now, because the API keeps only 7 days. The Iowa Mesonet holds NWS warnings since 2005. USCG MSIBs survive only as scattered PDFs since Homeport closed in April 2025 [[O13]](https://www.weather.gov/documentation/services-web-api) [[O17]](https://mesonet.agron.iastate.edu/info/datasets/vtec.html) [[O1]](https://content.govdelivery.com/attachments/USDHSCG/2025/04/16/file_attachments/3231761/MSIB%2011-25%20Homeport%20Decommissioning.pdf).
10. Test with about 200 fixture-based questions graded by code, in CI with replayed outputs and a local model. Release only at 100% verified numbers, at least 95% correct tool choice, at least 95% correct refusals and at least 90% key-fact accuracy.

---

## 1. How maritime and logistics companies use LLMs and NLP

### 1.1 What they claim

| Company | What the LLM does | Claimed results | Status of the evidence |
|---|---|---|---|
| **C.H. Robinson** (freight broker) | Reads emailed price requests, load tenders and appointment requests, then creates quotes and orders (Oct 2024) [[I11]](https://www.chrobinson.com/en-us/about-us/newsroom/press-releases/2024/generative-ai-for-freight-shipment-lifecycle/). By June 2025 it had "more than 30 AI agents", including LTL classification and truck posting [[I12]](https://www.chrobinson.com/en-gb/about-us/newsroom/news/2025/ch-robinson-scales-fleet-of-ai-agents-past-30/). Microsoft names Azure OpenAI as the stack [[I13]](https://www.microsoft.com/en/customers/story/19575-ch-robinson-azure-ai-studio); the company says it uses "proprietary large language models fine-tuned for freight transactions" [[I12]](https://www.chrobinson.com/en-gb/about-us/newsroom/news/2025/ch-robinson-scales-fleet-of-ai-agents-past-30/). | Oct 2024: 2,600 quotes a day, each in 32 seconds; 5,500 orders a day, each in 90 seconds (a tender once took "as much as four hours"); 3,000 appointments a day. June 2025: more than 1 million quotes; order handling "saving 600 hours of labor daily"; "over 75%" of LTL orders automated, up from 50%; "more than 3 million shipping tasks"; a "30% increase in productivity since 2023". | Company releases, plus a supplier's customer story. No error rates. The company says its agents work with "humans in the loop" (search excerpt of its newsroom), and Microsoft's story mentions "a human feedback loop" [[I13]](https://www.microsoft.com/en/customers/story/19575-ch-robinson-azure-ai-studio). |
| **Maersk** | Reads documents to prepare customs declarations, proposes HS codes and maps supply chains. A natural-language LLM tool is "in development" (WTO case study, Sep 2026) [[I14]](https://www.wto.org/english/tratop_e/dtt_e/aicasestudy/maersk_e.htm). A software vendor says Maersk runs about 90 apps on its platform and aims to handle about 90% of roughly 20 million customer emails a year automatically [[I15]](https://dify.ai/solutions/logistics-and-supply-chain). | Mapping work of "approximately 100 person-days" now runs "near instantaneously"; a pilot gave "40 per cent faster border crossing" [[I14]](https://www.wto.org/english/tratop_e/dtt_e/aicasestudy/maersk_e.htm). The vendor cites "$20M+" estimated annual value [[I15]](https://dify.ai/solutions/logistics-and-supply-chain). | The WTO case study relays Maersk's own written answers. The vendor figures are marketing and partly targets. "Every AI-generated classification ... is verified by a specialist" [[I14]](https://www.wto.org/english/tratop_e/dtt_e/aicasestudy/maersk_e.htm). |
| **CMA CGM** | Five-year partnership with Mistral AI from April 2025. AI agents answer tracking and operational questions, release cargo and process shipping documents [[I16]](https://mistral.ai/customers/cma-cgm/) [[I17]](https://www.cmacgm-group.com/en/news-media/ai-now-summit-ai-deployment-across-cma-cgm-group-operations). | "More than 55 AI projects", "over 200 identified use cases", "more than 54 million requests per year" in customer care. A staff assistant is rolling out to about 80,000 staff from 1 June 2026 [[I17]](https://www.cmacgm-group.com/en/news-media/ai-now-summit-ai-deployment-across-cma-cgm-group-operations). | Company and supplier pages. No accuracy or savings figures. "More complex cases are seamlessly escalated to human teams." |
| **project44** (shipment visibility) | Movement GPT, a natural-language assistant over shipment data (April 2023) [[I1]](https://www.project44.com/?p=1119) ⚠. Now an "MO" chat assistant, an AI newsfeed mapped to shipments in transit, and data-quality agents [[I2]](https://project44.com/supply-chain-ai/ai-disruption-navigator). Autopilot, a no-code agent platform with about 40 workflows (May 2026) [[I3]](https://www.freightwaves.com/news/project44-launches-autopilot-an-ai-enabled-logistics-operating-system-that-offers-infinite-labor). | "100,000 news posts analyzed hourly", "75% faster identification of disruption impact", "40% savings on disruption-related costs" [[I2]](https://project44.com/supply-chain-ai/ai-disruption-navigator). Autopilot: 4% lower freight spend and 70% less manual coordination [[I3]](https://www.freightwaves.com/news/project44-launches-autopilot-an-ai-enabled-logistics-operating-system-that-offers-infinite-labor). Trade press relays 1.2 billion shipments a year and a 70% cut in Home Depot's where's-my-order inquiries [[I4]](https://www.freightwaves.com/news/project44s-movement-and-disruption-navigator-are-transforming-visibility). | Vendor figures with no method given. Autopilot can route work to a human operator, and every agent action is logged. |
| **Flexport** (forwarder) | February 2025: more than 20 products, including Flexport Intelligence (shipment questions in plain language) and AI voice agents, on models from OpenAI, Anthropic and AWS [[I5]](https://techcrunch.com/2025/02/24/flexport-releases-onslaught-of-ai-tools-in-a-move-inspired-by-founder-mode/). September 2026: an MCP server that lets Claude, ChatGPT or Copilot track, quote and book freight, plus AI customs classification checked by licensed brokers [[I6]](https://freightwaves.com/news/flexport-mcp-server-ai-agents-freight-booking). | Agents handle "21 million tasks a year" [[I6]](https://freightwaves.com/news/flexport-mcp-server-ai-agents-freight-booking). | Press coverage of company claims. "Every exception routes to a human expert." |
| **Kpler** (commodity and vessel data) | Kpler Copilot answers questions in plain language inside its terminal. Kpler MCP connects its data to Claude, ChatGPT and Gemini. There are also six agents, for example for compliance [[I9]](https://kpler.com/product/commodities/kpler-ai) [[I10]](https://kpler.com/solutions/ai). | "Reduce decision time from hours to minutes" [[I10]](https://kpler.com/solutions/ai). | Vendor pages without launch dates, and inconsistent with each other ("10 years" against "15 years" of data). Users are told to "combine these insights with their own expertise". |
| **Windward** (maritime risk) | MAI Expert (June 2024) is a "virtual agent" for vessel risk assessment, adverse-media scanning, red-flag suggestions and drafting external communications, on Amazon Bedrock [[I7]](https://www.prnewswire.com/news-releases/windward-unveils-mai-expert-a-first-of-its-kind-maritime-ai-virtual-agent-powered-by-generative-ai-to-optimize-global-trade-and-risk-management-302184249.html) ⚠. The screening itself is "powered by Maritime AI™", Windward's own models; MAI Expert adds an "optional Gen AI summary" [[I8]](https://windward.ai/solutions/mai-expert/). | Screening time cut "by approximately 20 minutes per screening"; return on investment that "starts from 5x for small organizations and up to 88x for large ones" [[I7]](https://www.prnewswire.com/news-releases/windward-unveils-mai-expert-a-first-of-its-kind-maritime-ai-virtual-agent-powered-by-generative-ai-to-optimize-global-trade-and-risk-management-302184249.html). | Vendor claims. "Designed to support, not replace, human judgment", and outputs "should be reviewed and validated" [[I8]](https://windward.ai/solutions/mai-expert/). |
| **Xeneta** (freight rates) | Three early-access agents (Spend Optimization, Supplier Optimization, Capacity Planning), described as "AI-powered copilots" that "generate ready-to-send carrier communications" (October 2025) [[I18]](https://www.xeneta.com/news/xeneta-2025-summit-product-launches). "Every recommendation links straight back to the underlying data" (September 2026) [[I19]](https://www.xeneta.com/blog/six-months-of-building-the-freight-intelligence-you-asked-for). | "Cutting tender cycles from months to days" [[I18]](https://www.xeneta.com/news/xeneta-2025-summit-product-launches). | Vendor claims. |
| **Freightos** (freight marketplace) | Freightos AI (August 2026): agentic rate ingestion and quoting, and a quote assistant that estimates "the probability of winning the business", piloted with "at least 30 organisations" [[I21]](https://www.stattimes.com/technology/freightos-launches-freightos-ai-makes-india-first-market-for-pilots-1360272). An "AI-native" forwarder platform followed in November 2026 [[I20]](https://www.prnewswire.com/il/news-releases/freightos-launches-next-generation-forwarder-platform-advancing-from-digital-workflows-to-an-ai-native-freight-orchestration-network-302934752.html). | "Ready-to-send quotes in seconds" [[I20]](https://www.prnewswire.com/il/news-releases/freightos-launches-next-generation-forwarder-platform-advancing-from-digital-workflows-to-an-ai-native-freight-orchestration-network-302934752.html). | Vendor claims. "Suggestions only. You review, you decide. Nothing is ever sent without you" [[I21]](https://www.stattimes.com/technology/freightos-launches-freightos-ai-makes-india-first-market-for-pilots-1360272). |
| **Others** | Hapag-Lloyd has an internal AI assistant for managing APIs and a document chatbot for auditors [[I25]](https://hansa.news/hapag-lloyd-ai-assistant-for-interface-management/) [[I26]](https://databricks.com/customers/hapag-lloyd). Freight Right lets customers quote, track and start bookings through ChatGPT, Claude or Copilot, with the customer confirming [[I27]](https://splash247.com/freight-right-opens-ocean-freight-booking-to-ai-assistants/). | Bill-of-lading extraction vendors claim 97% to 99.7% field accuracy [[I29]](https://digiparser.com/solutions/bill-of-lading-parser) [[I30]](https://www.veryfi.com/document/bill-of-lading/). A vendor's own test of LLMs on a single 20-page bill of lading [[I28]](https://parseur.com/blog/llm-document-extraction-benchmark). | Excerpts and vendor claims only. |

### 1.2 What is verified and what is not

"Verified" here means confirmed by someone other than the company.

* **That the products exist and what they do** is confirmed by dated announcements and by technology and trade press [[I5]](https://techcrunch.com/2025/02/24/flexport-releases-onslaught-of-ai-tools-in-a-move-inspired-by-founder-mode/) [[I3]](https://www.freightwaves.com/news/project44-launches-autopilot-an-ai-enabled-logistics-operating-system-that-offers-infinite-labor).
* **Usage volumes are self-reported.** C.H. Robinson's are the most specific, and they agree across its 2024 and 2025 releases and Microsoft's story [[I11]](https://www.chrobinson.com/en-us/about-us/newsroom/press-releases/2024/generative-ai-for-freight-shipment-lifecycle/) [[I12]](https://www.chrobinson.com/en-gb/about-us/newsroom/news/2025/ch-robinson-scales-fleet-of-ai-agents-past-30/) [[I13]](https://www.microsoft.com/en/customers/story/19575-ch-robinson-azure-ai-studio). CMA CGM's 54 million requests a year and Flexport's 21 million tasks are also self-reported.
* **No product reviewed publishes accuracy, error rates or an evaluation method.** The WTO case study comes closest to independent publication, and it relays the company's own answers [[I14]](https://www.wto.org/english/tratop_e/dtt_e/aicasestudy/maersk_e.htm). Freightos, Flexport, Windward, Maersk, CMA CGM and (in a search excerpt) C.H. Robinson say instead that people review the outputs or handle the exceptions [[I21]](https://www.stattimes.com/technology/freightos-launches-freightos-ai-makes-india-first-market-for-pilots-1360272) [[I6]](https://freightwaves.com/news/flexport-mcp-server-ai-agents-freight-booking) [[I8]](https://windward.ai/solutions/mai-expert/) [[I17]](https://www.cmacgm-group.com/en/news-media/ai-now-summit-ai-deployment-across-cma-cgm-group-operations). That suggests they do not trust unreviewed output either.
* **The only independent evidence is surveys.**
  * BCG with Alpega surveyed more than 180 logistics providers and shippers in January 2026. About 40% of providers have moved past pilots, about one in ten has scaled AI across core operations, and "just 13%" report measurable value. Unclear return on investment and missing skills are the main obstacles [[I22]](https://www.bcg.com/press/27march2026-ai-expectations-rise-in-logistics-scaled-adoption-remains-limited).
  * A separate BCG executive survey of 30 large firms found 80% name a single standalone tool as their most useful AI solution [[I23]](https://www.bcg.com/publications/2026/ai-is-already-moving-the-logistics-industry-forward) (excerpt).
  * A trade survey reports that only 7% of logistics firms strongly trust AI recommendations [[I24]](https://www.supplychain247.com/article/logistics-ai-use-adoption-trust-study/technology) (excerpt, secondary).

### 1.3 What this means for the advisor

1. **The advisor belongs to a crowded category.** It is plain-language access to your own data, like project44's MO, Flexport Intelligence and Kpler Copilot. None of them publishes accuracy, so publishing a measured verification rate (section 7) is cheap and would set this project apart.
2. **Copy two design choices.** Windward lets the LLM summarise but never compute the risk score [[I8]](https://windward.ai/solutions/mai-expert/), and Xeneta links every recommendation back to its data [[I19]](https://www.xeneta.com/blog/six-months-of-building-the-freight-intelligence-you-asked-for). For this project, the dashboard panel each number came from plays the role of the human reviewer.
3. **MCP access is a small extra, not a priority.** Flexport, Kpler and Freight Right expose their data to outside assistants over MCP. Once the tools in section 6 exist, an MCP wrapper is little extra work.
4. **Do not benchmark against vendor accuracy figures.** None can be checked. Extraction claims of 97% to 99.7% [[I29]](https://digiparser.com/solutions/bill-of-lading-parser) matter only if the project starts parsing PDFs (MSIBs, section 2.3), and then it must measure its own accuracy.

---

## 2. Maritime-specific NLP tasks

### 2.1 Normalising the AIS destination field to UN/LOCODE

**The field.**

* AIS Class A message 5 carries a 20-character destination in 6-bit text and an ETA in MMDDHHMM UTC, with no year [[N12]](https://navcen.uscg.gov/node/85) (excerpt).
* IMO guidance from 2004, still the reference, recommends UN/LOCODEs written as `AE DXB>NL RTM` (from, then `>`, then to) [[N1]](https://law.resource.org/pub/us/cfr/ibr/inc/imo/imo.circ.0244.2004.pdf) ⚠. It reserves:
  * `?? ???` for an unknown next port;
  * `XX XXX` for a departure port without a code;
  * `===` followed by the English name for a destination without a code;
  * `=== US WC` and similar for a general area only.
* Compliance is partial. The IMO text itself notes that mariners use "different names for the same location" [[N1]](https://law.resource.org/pub/us/cfr/ibr/inc/imo/imo.circ.0244.2004.pdf). One thesis lists GENOA, ITGEO, GENOVAIT and ITALYGE for the same port [[N7]](https://webthesis.biblio.polito.it/8456/1/tesi.pdf) (excerpt).
* The project's own audit found that substring matching sent BALBOA, ATLANTA and CALLAO to Los Angeles-Long Beach [[L1]](#references).

**Approaches in research and in production.**

* **Cleaning, then matching against a list of port names.** A 2019 conference paper reports that this improves the accuracy of the predicted destination by 20% over the raw field, on one month of labelled AIS data [[N4]](https://doi.org/10.1109/OCEANSE.2019.8867139) (excerpt, ⚠).
* **Edit distance.** The WAY paper (IEEE journal 2023, arXiv 2025) matches destination strings to port names and UN/LOCODEs by Damerau-Levenshtein similarity and keeps matches above 0.75. Its data cover 5,103 ships, about 17 million messages and 3,243 ports from 2016 to 2020. It reports accuracy for predicting the destination from the track, not a rate for the string matching itself [[N2]](https://arxiv.org/abs/2512.13190) (part-read).
* **In production.** The EU maritime safety agency's system "uses the Natural language processing (NLP) AI algorithms to translate the free text AIS-reported 'destinations' into standardized UNECE location codes" (October 2023). It publishes no accuracy figure [[N3]](https://www.emsa.europa.eu/newsroom/latest-news/item/5044-another-step-in-the-development-of-ai-applications-in-ims.html) ⚠.
* **Commercially.** Spire's vessel API matched destinations to UN/LOCODE and warned that "there is no standard for these values" [[N6]](https://faq.spire.com/migration/spire-maritime-ais-destination-matched-port) (excerpt; the page now returns 404).
* **LLMs.** I found no published evaluation of LLMs for this normalisation. Recent LLM work predicts destinations from tracks instead [[N13]](https://arxiv.org/abs/2606.08633) (excerpt).

**A separate problem: whether the declared destination is true.** Yang, Wu and Wang (2021) built a model that judges whether bulk carriers' AIS destination reports are correct, with 84.1% accuracy [[N5]](https://research.polyu.edu.hk/en/publications/can-we-trust-the-ais-destination-port-information-for-bulk-shipsi/) (excerpt, ⚠). Wrong or stale declarations are common enough to need their own check. Normalisation should therefore output a confidence, and the result should be checked against position, course and ETA.

**Reference data.**

* UN/LOCODE is published twice a year as CSV, TXT and MDB files [[N8]](https://uncefact.github.io/tools-methods) (excerpt).
* Function code "1" marks a port [[N10]](https://www.sfmx.org/wp-content/uploads/2017/10/UN-LOCODE-Manual.pdf) (excerpt, ⚠).
* The list holds about 103,000 locations as of 2026, according to Wikipedia [[N11]](https://en.wikipedia.org/wiki/UN/LOCODE) (excerpt, approximate).
* Read every field as text: Namibia's country code "NA" is parsed as missing by many tools [[N9]](https://datahub.io/core/un-locode) (excerpt).

**Recommended pipeline (my design).**

1. Clean the text: upper-case, trim, collapse spaces, keep `>` and `=`, and drop trailing ETA fragments.
2. Parse the IMO pattern (`CC LLL>CC LLL` with or without spaces, plus `?? ???`, `XX XXX` and `===name`), and take the part after `>` [[N1]](https://law.resource.org/pub/us/cfr/ibr/inc/imo/imo.circ.0244.2004.pdf).
3. Check any code against the current UN/LOCODE release, keeping only entries with function "1".
4. Look for an exact match in a curated alias table for each port and port complex: names, abbreviations, terminals, anchorages and pilot stations.
5. Use Damerau-Levenshtein similarity of at least 0.75, as in WAY [[N2]](https://arxiv.org/abs/2512.13190), only when the best candidate is unique and clearly ahead of the next. Also check that the ship is in a plausible area and heading for that port.
6. Otherwise return "unresolved". Never fall back to substring matching.
7. Offline only: an LLM may suggest candidates for frequent unresolved strings, chosen from the port registry, and a person approves each new alias. Nothing in the live path depends on a model.
8. Measure on a labelled sample of distinct strings, stratified by message volume. Report precision on resolved strings and coverage (the share of messages resolved), both weighted by messages. A reasonable release target is at least 98% precision, at whatever coverage that allows. That is a target, not a measured result.

**Value: high.** The planned feature "ships inbound with a declared destination" depends on this. The destination text exists only in the live feed, not in the NOAA archive, so it must be archived from the first day [[L1]](#references).

### 2.2 Extracting supply-chain disruption events from news

**GDELT is fast but inaccurate.**

* It updates its event tables every 15 minutes and machine-translates news in 65 languages, according to its 2015 announcement [[N16]](https://blog.gdeltproject.org/gdelt-2-0-our-global-world-in-realtime/) ⚠. Latency is low.
* Accuracy is the problem. A 2025 manual audit of 1,200 records from 2021 found key-field accuracy of "only approximately 55%": about 56% for English sources and 53% for others. Duplication was "as high as 20%" [[N14]](https://www.mdpi.com/2306-5729/10/10/158) (part-read).
* The UK statistics office calls GDELT "an experimental project" with "significant concerns about the data quality" [[N15]](https://www.ons.gov.uk/peoplepopulationandcommunity/birthsdeathsandmarriages/deaths/methodologies/globaldatabaseofeventslanguageandtonegdeltdataqualitynote) ⚠.

**Research systems.**

* SHIELD (EMNLP 2024, industry track) combines LLM-built event templates with a fine-tuned RoBERTa event detector. It was tested on 12,070 paragraphs from 365 sources and beat GPT-4o prompting at predicting disruptions. I could not find its extraction F1 in what I could read [[N17]](https://aclanthology.org/2024.emnlp-industry.24) (excerpt, ⚠).
* Other studies use small hand-labelled sets, for example 120 articles about one company's suppliers [[N23]](https://opus.lib.uts.edu.au/handle/10453/192545) (excerpt).
* I found no standard benchmark with published F1 for supply-chain disruption extraction.

**Commercial risk feeds.** These are vendor claims. None publishes accuracy or measured detection delay.

* **Everstream** offers "First-to-Report Intelligence" and analyses "1000-1500 potential disruptions daily", with "24/7 Human Validation – Expert analysts verify all alerts to eliminate false positives" [[N18]](https://www.everstream.ai/).
* **Resilinc EventWatch AI** scans "over 104 million sources" in "100+ languages and 200 countries". A customer says response time fell "from weeks to mere hours" [[N19]](https://resilinc.ai/?p=35833).
* **Prewave** covers 400+ languages and says it cut one customer's time to respond by 3 days [[N20]](https://www.prewave.com/platform/monitoring-and-alerting) (excerpt; the page returned no text). The Forrester study about it was commissioned by Prewave [[N21]](https://tei.forrester.com/go/prewave/holisticsupplierriskmanagementplatform) (excerpt).
* **project44** analyses 100,000 news posts an hour [[I2]](https://project44.com/supply-chain-ai/ai-disruption-navigator).

The feed that says most about how it reaches precision, Everstream, credits paid analysts. That is the ingredient a near-zero budget lacks.

**A free structured alternative.** IMF PortWatch, which the project already ingests, flags ports at risk by intersecting disaster alerts from the Global Disaster Alert and Coordination System (GDACS) with port locations [[N22]](https://geo.btaa.org/catalog/c23fcd1f-117b-4ce0-8304-d14896e8ffad) (excerpt).

**Value: low to medium.** Weather, fog, channel closures and port-condition settings move US anchorage queues most, and they are announced in structured official feeds (section 2.3). News adds strikes, terminal outages and accidents. If news is used at all, keep it as a timeline that a person approves, and never let it feed a number.

### 2.3 Official notices: what is available live and historically

**NWS marine warnings through api.weather.gov.**

* `/alerts` holds only "alerts issued over the past seven days". For an official archive, NWS says to "reach out to the National Centers for Environmental Information (NCEI)" [[O13]](https://www.weather.gov/documentation/services-web-api). The NWS geolocation guide repeats the 7-day window [[O15]](https://www.weather.gov/media/documentation/docs/NWS_Geolocation.pdf).
* Formats: GeoJSON or JSON-LD by default, CAP v1.2 XML for each alert, and ATOM indexes [[O14]](https://www.weather.gov/documentation/services-web-alerts).
* A User-Agent header is required. Rate limits are "not public information" [[O13]](https://www.weather.gov/documentation/services-web-api), and NWS recommends polling "no more than every 30 seconds" [[O14]](https://www.weather.gov/documentation/services-web-alerts).
* Marine filters: `region_type=marine`; marine regions `AL, AT, GL, GM, PA, PI`; marine areas such as `GM` and `PZ` [[O16]](https://api.weather.gov/openapi.json) (part-read).
* Geometry traps, from my reading of the guide [[O15]](https://www.weather.gov/media/documentation/docs/NWS_Geolocation.pdf):
  * Special Marine Warnings carry polygons.
  * Marine Weather Statements may be issued against counties, public zones or marine zones.
  * Querying by zone code misses alerts issued by county.

  So query by point, or by marine zone and county together.

**Iowa Environmental Mesonet (IEM): the practical source for backtests.**

* It holds every NWS watch, warning and advisory product carrying a VTEC code since 12 November 2005, and Special Marine Warning polygons since 1 January 2002. Marine event codes include `MA` (marine), `SC`, `GL`, `HF` and `SE` [[O17]](https://mesonet.agron.iastate.edu/info/datasets/vtec.html).
* Downloads [[O18]](https://mesonet.agron.iastate.edu/request/gis/watchwarn.phtml) come as zipped shapefile plus CSV, CSV, Excel or KML. They filter by time (`sts`/`ets`), forecast office, state and event code. Unfiltered requests are limited to one year [[O19]](https://mesonet.agron.iastate.edu/cgi-bin/request/gis/watchwarn.py?help).
* A JSON API, `vtec_events_bywfo.py`, lists events by forecast office, year, event code and dates, in JSON, CSV or XLSX [[O20]](https://mesonet.agron.iastate.edu/json/vtec_events_bywfo.py?help).
* Raw NWS text products go back to about 1996 and are more complete from about 1998 [[O21]](https://mesonet.agron.iastate.edu/info/datasets/afos.html).
* Caveats: only the first polygon of each warning is archived, event numbers are not always unique, and some fields come from "unofficial IEM logic" [[O17]](https://mesonet.agron.iastate.edu/info/datasets/vtec.html).

**US Coast Guard.**

* **Homeport is gone.** The Coast Guard "retired Homeport as of April 12, 2025" (MSIB 11-25, which I read) [[O1]](https://content.govdelivery.com/attachments/USDHSCG/2025/04/16/file_attachments/3231761/MSIB%2011-25%20Homeport%20Decommissioning.pdf).
* **Port status** (Open, Open with Restrictions, Closed) moved to the NAVCEN website [[O2]](https://www.uscg.mil/Homeport) [[O3]](https://navcen.uscg.gov/port-status) (excerpts; NAVCEN refused automated fetches with HTTP 403). A cached NAVCEN page shows a table per zone with port, status, comments and last-changed time. I found no history of these statuses, so the project would have to poll the page and archive changes.
* **MSIBs.** NAVCEN also hosts a national MSIB library [[O4]](https://navcen.uscg.gov/msib-national) (excerpt; HTTP 403). Local MSIBs are PDFs spread across GovDelivery and sector web pages. Examples are MSIB 19-24, which set Port Condition ZULU for Hurricane Beryl in July 2024 [[O8]](https://content.govdelivery.com/attachments/USDHSCG/2024/07/08/file_attachments/2930140/MSIB_19-24_Port_Condition_Zulu_Hurricane_Beryl.pdf) (excerpt), and Sector Jacksonville's MSIB list [[O9]](https://www.atlanticarea.uscg.mil/Our-Organization/Southeast-District/Units/Sector-Jacksonville/Sector-Jacksonville-MSIBs) (excerpt). MSIB 11-25 points readers to the Maritime Commons RSS feed for updates [[O1]](https://content.govdelivery.com/attachments/USDHSCG/2025/04/16/file_attachments/3231761/MSIB%2011-25%20Homeport%20Decommissioning.pdf) [[O10]](https://www.news.uscg.mil/maritime-commons/Category/23890/marine-safety-information-bulletins) (excerpt; HTTP 403).
* **Port conditions** depend on when sustained gale-force winds (34 to 47 knots) are predicted to reach the Captain of the Port's zone. RECOVERY follows once they are no longer predicted [[O5]](https://www.navcen.uscg.gov/sites/default/files/pdf/Port_Conditions.pdf) (read):

  | Condition | Winds predicted within |
  |---|---|
  | WHISKEY | 72 hours |
  | X-RAY | 48 hours |
  | YANKEE | 24 hours |
  | ZULU | 12 hours |

* **ZULU closes the port** to all transits, according to Sector Houston-Galveston. Sector plans differ: that sector's 2026 bulletin times the conditions to tropical-storm conditions [[O7]](https://content.govdelivery.com/attachments/USDHSCG/2026/06/01/file_attachments/3669015/MSIB%2026-05%20Severe%20Weather%20Safety%20Planning%20for%20Vessels%20and%20Facilities_signed.pdf) (excerpt), and the federal regulation for one port area uses gale-force winds within 12 hours [[O6]](https://www.law.cornell.edu/cfr/text/33/165.791) (excerpt).
* **Gone or low priority.**
  * A FEMA map service that once mirrored USCG port status returned "Service not found" on 14 December 2026 [[O12]](https://gis.fema.gov/arcgis/rest/services/Partner/Port_Status_read_only/FeatureServer/0).
  * Weekly Local Notices to Mariners are PDFs per district [[O11]](https://www.navcen.uscg.gov/node/649) (excerpt).

**National Hurricane Center.**

* NHC publishes an "earliest reasonable" arrival time for tropical-storm-force winds, with at most a 1-in-10 chance that they arrive earlier, for places with at least a 5% chance of such winds. The files come as KMZ, shapefile and GRIB2 [[O22]](https://www.nhc.noaa.gov/arrivaltimes) (excerpt).
* They update every 6 hours, and every 3 hours when a storm is near the coast [[O24]](https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer) (excerpt). There are archive folders for each storm. The NHC GIS page refused automated access [[O23]](https://www.nhc.noaa.gov/gis/).
* Port conditions follow forecast wind arrival, so these files can approximate past WHISKEY-to-ZULU timelines where MSIBs are missing. Check that approximation against the MSIBs that do exist.

**Availability for backtesting.**

| Source | Live access | History | Format | Use in this project |
|---|---|---|---|---|
| NWS alerts (api.weather.gov) | `/alerts/active`, polled at most every 30 s | 7 days; NCEI on request | GeoJSON, JSON-LD, CAP 1.2 XML, ATOM | Archive every alert for the port marine zones from now on |
| IEM VTEC archive | near real time | all VTEC products since 2005; marine polygons since 2002 | shapefile with CSV, CSV, Excel, KML; JSON API | Main backtest source for weather alerts |
| IEM text archive | n/a | NWS text since about 1996 | plain text | Fallback for products without VTEC codes |
| NHC wind arrival times | every 6 h; 3 h near the coast | storm archive folders (start year not checked) | KMZ, shapefile, GRIB2 | Stand-in for port-condition timing |
| USCG port status (NAVCEN) | table per zone with last-changed time | none found | HTML (automated fetch refused) | Poll politely, archive changes, check the terms of use |
| USCG MSIBs | GovDelivery, sector pages, Maritime Commons RSS | scattered PDFs back several years | PDF | Build a hurricane timeline by hand for the main ports |
| Local Notices to Mariners | weekly per district | weekly PDFs | PDF | Low priority |
| GDELT | every 15 min | GDELT 2.0 since 2015 | CSV | Not recommended (section 2.2) |

### 2.4 NLP tasks at a glance

| Task | Data source | Method | Achievable accuracy (public evidence) | Value to this project |
|---|---|---|---|---|
| AIS destination to UN/LOCODE | Live AIS static messages (archive them; the NOAA archive lacks the field [[L1]](#references)) | IMO-format parser, alias table, Damerau-Levenshtein of at least 0.75 [[N2]](https://arxiv.org/abs/2512.13190), no answer on ties, offline LLM suggestions approved by a person | Not public for US ports. A 20% gain over the raw field in one study [[N4]](https://doi.org/10.1109/OCEANSE.2019.8867139); EMSA runs it in production with no figure [[N3]](https://www.emsa.europa.eu/newsroom/latest-news/item/5044-another-step-in-the-development-of-ai-applications-in-ims.html). Measure on your own labelled sample | **High**: inbound-ship counts and per-vessel waits |
| Is the declared destination plausible? | AIS position, course, ETA | Rules: heading, distance and ETA consistency; flag stale declarations | 84.1% for a model judging report correctness on bulk ships [[N5]](https://research.polyu.edu.hk/en/publications/can-we-trust-the-ais-destination-port-information-for-bulk-shipsi/) | **High**: avoids counting wrong inbound ships |
| AIS ETA parsing | AIS message 5 | Rules: MMDDHHMM UTC, infer the year, reject impossible values [[N12]](https://navcen.uscg.gov/node/85) | Not public; deterministic | Medium |
| NWS marine alert ingestion | api.weather.gov live, IEM history | Read structured CAP and VTEC fields, then a spatial join to port zones. No LLM | Fields are structured. The main risk is zone mapping [[O15]](https://www.weather.gov/media/documentation/docs/NWS_Geolocation.pdf) | **High**: fog and wind closures drive queues |
| USCG port status and port conditions | NAVCEN status table, MSIB PDFs | Poll and compare the table; regex for WHISKEY, X-RAY, YANKEE, ZULU or RECOVERY plus a date; LLM only for free-text restrictions, with review | Not public | **High** in hurricane season |
| Restrictions in MSIBs and Notices to Mariners | PDFs | Extract text, then LLM extraction to a JSON schema (closure, draft limit, daylight only, dates), approved by a person | Not public for this kind of document | Medium |
| News disruption events | GDELT, trade-press RSS, GDACS through PortWatch | Keyword filter, LLM classification, deduplication, approval by a person | GDELT key fields about 55% accurate, up to 20% duplicates [[N14]](https://www.mdpi.com/2306-5729/10/10/158); vendors publish nothing | Low to medium: background only |
| Question intent and scope | User questions | Rules and port names first; an LLM classifier with a fixed label list as fallback | Measure it (section 7) | **High** |
| Writing the answer from tool outputs | Tool outputs | Structured output, checked by deterministic code; templates as fallback | Enforced rather than estimated (section 3.2) | **High** |

---

## 3. Design patterns for grounded data assistants

### 3.1 Fixed tools, text-to-SQL or retrieval

| Pattern | Suits | Evidence | Verdict |
|---|---|---|---|
| **Fixed tool calls** (typed functions with SQL written by the team) | A small, known question space over your own tables | Widely supported: "All models hosted on Groq support tool use" [[P11]](https://console.groq.com/docs/tool-use); Ollama supports tools [[P32]](https://docs.ollama.com/capabilities/tool-calling); Claude supports strict tool use [[D11]](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) (part-read). Anthropic advises the simplest solution that works, with predefined code paths where they suffice [[D1]](https://www.anthropic.com/engineering/building-effective-agents) (excerpt, ⚠) | **Use.** Every number comes from tested code |
| **Text-to-SQL** | Open-ended analysis over a large schema | The best BIRD test score visible on the leaderboard was 83.40, against 92.96 for people [[D2]](https://bird-bench.github.io/) (part-read). On Spider 2.0 the paper's best agent solved 21.3% [[D4]](https://arxiv.org/abs/2411.07763) ⚠; the undated leaderboard tops are now 96.70 (Snow), 76.23 (Lite) and 65.6 (DBT) [[D3]](https://spider2-sql.github.io/). Experts found annotation errors in 52.8% of BIRD Mini-Dev and 62.8% of Spider 2.0-Snow items, and correcting them reshuffles the rankings [[D5]](https://arxiv.org/abs/2601.08778) | **Not now.** On BIRD the best system still gets roughly 1 in 6 queries wrong, and the benchmarks are noisy. Perhaps later, as a read-only "analyst mode" that shows its SQL, with row limits over views |
| **Retrieval (RAG)** | Methodology, glossary, notice text, "how is this computed?" | Groundedness metrics exist for exactly this case [[E6]](https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/faithfulness/) | **Use for text only.** Never retrieve numbers from text chunks |

### 3.2 Stopping numeric hallucinations

**Evidence that prompting alone is not enough.**

* Models from 1.7 to 20 billion parameters cite table values wrongly or leave them out, and reasoning models' self-reflection does not remove the errors [[D6]](https://aclanthology.org/2026.acl-long.762.pdf) (excerpt).
* Work on table question answering moves arithmetic into executed code [[D7]](https://arxiv.org/abs/2410.12846) (excerpt, ⚠) and checks answers by running generated code against the table [[D8]](https://aclanthology.org/2026.acl-long.1612.pdf) (excerpt).
* Asking the model to verify itself (Chain-of-Verification) reduces hallucinations but does not remove them, because the same model checks its own work [[D9]](https://aclanthology.org/2024.findings-acl.212) (excerpt, ⚠).
* In the April 2026 snapshot of Vectara's leaderboard, even the best models add unsupported content to about 23% of summaries, on a newer and harder test whose rates are not comparable with earlier versions [[D16]](https://github.com/vectara/hallucination-leaderboard) (excerpt).
* On the FaithBench benchmark, the best detectors were right only about half the time [[D17]](https://arxiv.org/abs/2410.13210) (excerpt, ⚠).

The conclusion is to enforce grounding in code rather than hope for it.

**Recipe.**

1. **Tools return evidence envelopes.** Every value carries an id, unit, `as_of` time, source and status (section 6.2).
2. **Derived numbers come from tools.** Changes, ratios, ranks, trend labels and comparison winners are computed in code (for example `compare_periods` returns `pct_change`). The model never does arithmetic.
3. **The model returns JSON, not prose.** It returns claims that each cite evidence ids, with text that uses placeholders such as `{E1.waiting_at_anchor}`. Use schema-constrained output where the provider supports it: Claude's JSON-schema output and strict tools [[D11]](https://platform.claude.com/docs/en/build-with-claude/structured-outputs), Ollama's `format` [[P33]](https://docs.ollama.com/capabilities/structured-outputs), and Groq's JSON mode [[P11]](https://console.groq.com/docs/tool-use). A renderer then fills in the values with their labels, for example "14 vessels waiting at anchor".
4. **A verifier checks the final text.** Every number, number word, percentage and date must equal an evidence value as displayed. Every port, vessel and date range named must appear in the evidence. Required caveats must be present (section 6.3).
5. **On failure, retry once.** Send the model the list of failures. If it fails again, answer from the template (section 3.6) and log the case for the test set.
6. **Know the limit.** A number check cannot catch a correct number attached to the wrong thing, such as Long Beach's queue reported for Savannah. Placeholders that carry their own label and port, and a check that each claim's entities match its evidence, close most of that gap.

NeMo Guardrails has a model-based fact-checking rail that scores answers from 0 to 1 and blocks below 0.5 [[D12]](https://docs.nvidia.com/nemo/guardrails/latest/configure-guardrails/guardrail-catalog/fact-checking) (excerpt). That suits prose. For numbers, a deterministic check is both stronger and free.

### 3.3 Citations with timestamps

* Code, not the model, builds a closing "Sources" line from the evidence envelopes used: dataset, port or zone, `as_of` in UTC and local time, and method version. For example: "Live AIS queue classifier v3, as of 15:00 UTC; NWS alerts as of 14:55 UTC".
* Claude's Citations feature returns exact quoted spans from supplied documents [[D10]](https://platform.claude.com/docs/en/build-with-claude/citations) (excerpt). It is useful for answers about MSIB text, but it is tied to one provider. A provider-neutral evidence-id scheme works with any model.

### 3.4 Stale data and missing coverage

* **Give each source a freshness class.** The live AIS queue updates in minutes; PortWatch is weekly and about 6 days behind; the NOAA archive is 3 to 5 months behind [[L1]](#references). Answers say which kind of figure they use.
* **Every tool returns a status:** `ok`, `stale`, `no_coverage` or `error`. This applies the plan's rule that responses "distinguish 'no data', 'stale' and 'error' from real values" [[L1]](#references). Code inserts the matching caveat sentence; the model is not trusted to remember it.
* **Keep the plan's honesty rules.** Ports with little traffic keep the label "too little traffic to forecast", and a forecast is shown only if it passed the release gate. Otherwise the advisor says no forecast is available [[L1]](#references).
* **Never answer from memory.** If every tool fails, the advisor says so and links to the dashboard. A failure must never read like a calm port.

### 3.5 Out-of-scope requests and the three hard question types

* **Scope**: the ports and complexes in the registry; queue, berth, waiting-time, forecast and alert metrics; how the system works.
  * **Out of scope**: freight rates, berth bookings, legal or regulatory advice, ports not covered, personal data and general chat.
  * **Refusals**: a short refusal plus a list of what the advisor can answer. Use rules and port names first, then a classifier that must pick from a fixed label list. NeMo's topical rails and topic-control model are reference designs [[D13]](https://docs.nvidia.com/nemo/guardrails/latest/configure-guardrails/colang/colang-1/tutorials/6-topical-rails) (excerpt).
* **"Is Savannah getting worse?"** A tool computes the trend label from rules, for example the 7-day change set against that port's own history. The model only reports it.
* **"Houston or New Orleans next week?"** Compare the two ports' forecast queues and waits with their intervals, current alerts and data freshness. Then list what the data do not cover: berth windows, terminal capacity, draft limits, cargo, rates and labour. Do not give an instruction such as "send it to Houston". New Orleans is reported as part of the Lower Mississippi complex [[L1]](#references), so the comparison is at complex level.
* **"Why is the Los Angeles-Long Beach queue high?"** List the signals observed in the same window: arrivals against normal, berth occupancy, active NWS or USCG notices and port condition, each with its source and time. Say that they coincide, not that they caused the queue.

### 3.6 Deterministic fallbacks

* **Every intent has a template** filled from the same evidence envelopes. Templates are used when no model is configured, when the model times out, when verification fails twice, or when the daily spend cap is reached. The interface says the answer came from a template.
* **This is proven at scale.** The Associated Press published template-generated earnings stories with Automated Insights. It produced about 3,000 stories a quarter, roughly ten times its previous output, after two months of checking machine output against the source releases [[D14]](https://techcrunch.com/2014/07/01/the-ap-is-using-robots-to-write-earnings-reports) [[D15]](https://www.journalism.co.uk/how-ap-is-using-automation-to-increase-story-output-tenfold/) (excerpts, ⚠).

### 3.7 Prompt injection, cost and privacy

* **Third-party text is data.** Notice text, NWS descriptions and news reach the model only as quoted data fields, never as instructions. Tools are read-only and take parameters: no free SQL and no URL fetching.
* **Cost controls.** Keep the plan's per-IP rate limit and daily spend cap [[L1]](#references). Planning tool calls in code (section 6.1) also cuts each question to one or two model calls.
* **Privacy.** Choose a provider that does not train on inputs (section 5). Questions such as "where should I route my ship" can be commercially sensitive. Keep logs for a limited period.

---

## 4. Evaluating grounded assistants

### 4.1 What to measure

| Metric | Definition | How to grade | Notes |
|---|---|---|---|
| **Numeric faithfulness** | Share of numbers in an answer that match the evidence | Code | Must be 100% for shipped answers. Also track how often the first attempt passes |
| **Claim groundedness** (prose) | Supported claims divided by all claims, as in Ragas [[E5]](https://arxiv.org/abs/2309.15217) ⚠ [[E6]](https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/faithfulness/) | A small local classifier. HHEM-2.1-Open (Apache-2.0) runs on CPU, and Ragas can use it in place of an LLM judge [[E8]](https://huggingface.co/vectara/hallucination_evaluation_model) [[E9]](https://www.vectara.com/blog/hhem-2-1-a-better-hallucination-detection-model) [[E6]](https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/faithfulness/). MiniCheck (770M parameters) matches GPT-4 on its benchmark at about 400 times lower cost [[E7]](https://aclanthology.org/2024.emnlp-main.499) (excerpts) | Monitor only, because detectors miss many hard cases [[D17]](https://arxiv.org/abs/2410.13210) |
| **Answer correctness** | Key facts (port, trend direction, comparison result, interval present) against gold answers computed from fixtures | Code | |
| **Tool selection** | Right tool with the right arguments (LOCODE, dates) | Code, by exact or structured match, as in the Berkeley Function Calling Leaderboard [[E14]](https://gorilla.cs.berkeley.edu/leaderboard.html) (excerpt) | Epoch AI's review rates that benchmark "Flawed" [[E15]](https://epoch.ai/benchmarks/berkeley-function-calling-leaderboard/review) (excerpt); keep gold labels under review |
| **Consistency** | pass^k: the chance that all k runs of a question succeed [[E1]](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | Code | In the τ-bench paper, GPT-4o's pass^8 fell below 25% on the retail tasks [[E16]](https://arxiv.org/abs/2406.12045) (excerpt, ⚠) |
| **Refusals** | Share of out-of-scope questions refused, and share of in-scope questions wrongly refused | Code | |
| **Disclosure** | Caveat present whenever the fixture is stale or has no coverage | Code | |
| **Latency and cost** | 95th-percentile latency, tokens per answer | Code | |

Anthropic's guidance on graders [[E1]](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents):

* "We recommend choosing deterministic graders where possible, LLM graders where necessary."
* Check LLM graders against human grading.
* Let a judge answer "Unknown".
* Read the transcripts.

### 4.2 Pitfalls of LLM-as-judge

* **Position bias.** Changing the order of two answers alone let Vicuna "beat" ChatGPT on 66 of 80 questions [[E11]](https://aclanthology.org/2024.acl-long.511) (excerpt, ⚠).
* **Verbosity and self-enhancement bias.** The MT-Bench study documented both, alongside position bias, even though GPT-4 as judge agreed with people more than 80% of the time [[E10]](https://arxiv.org/abs/2306.05685) (excerpt, ⚠).
* **Self-preference.** Judges favour their own outputs, and how strongly tracks how well they recognise them [[E12]](https://arxiv.org/abs/2404.13076) (excerpt, ⚠).
* **Style bias.** A 2026 study found it larger than position bias [[E13]](https://arxiv.org/abs/2604.23178) (excerpt).

What follows for this project:

* Grade numbers, tools and refusals with code.
* If an LLM judges prose, use a different model family from the generator, swap answer positions in pairwise comparisons, use a written rubric, and allow "Unknown".

### 4.3 How many test questions

**What practitioners use.**

* Anthropic: "20-50 simple tasks drawn from real failures is a great start" [[E1]](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).
* Anthropic's documentation examples range from 50 question groups to 1,000 labelled items [[E4]](https://platform.claude.com/docs/en/test-and-evaluate/develop-tests) (part-read).
* τ²-bench's text set fixes 50 tasks per domain [[E17]](https://github.com/sierra-research/tau2-bench).
* Spider 2.0 has 632 tasks [[D3]](https://spider2-sql.github.io/) (excerpt).

**What the statistics allow.** The table below gives the half-width of a 95% confidence interval for a pass rate (my calculation: 1.96 × √(p(1−p)/n)).

| Observed pass rate | n = 50 | n = 100 | n = 200 | n = 400 |
|---|---|---|---|---|
| 80% | ±11.1 pts | ±7.8 | ±5.5 | ±3.9 |
| 90% | ±8.3 | ±5.9 | ±4.2 | ±2.9 |
| 95% | ±6.0 | ±4.3 | ±3.0 | ±2.1 |

* **Gate on the overall set.** With 25 questions per category the interval is about ±12 points at 90%. Category results are for diagnosis.
* **Paraphrases are not independent questions.** Clustered standard errors "can be over three times as large as naive standard errors" [[E2]](https://www.anthropic.com/engineering/statistical-approach-to-model-evals).
* **Compare versions on the same questions.** Paired comparison is "free" variance reduction [[E2]](https://www.anthropic.com/engineering/statistical-approach-to-model-evals) [[E3]](https://arxiv.org/abs/2411.00640) ⚠.
* **Zero failures still leaves some risk.** With zero failures in n trials, the 95% upper bound on the failure rate is about 3/n (the "rule of three"): 1.5% for n = 200 and 1% for n = 300.

### 4.4 Regression tests in CI

* **promptfoo's GitHub Action** runs a before-and-after comparison on pull requests that change prompts [[E18]](https://www.promptfoo.dev/docs/integrations/github-action/).
* **Its cache** "stores LLM requests and outputs, which can be reused in future runs to save cost" [[E19]](https://www.promptfoo.dev/docs/integrations/ci-cd/).
* **Code-only checks** include `equals`, `contains`, `regex`, `is-json`, `javascript` and `python`, and the tool can target local Ollama models [[E20]](https://www.promptfoo.dev/docs/configuration/expected-outputs/) (part-read).
* **A plain pytest harness** that replays recorded model outputs gives the same result with no new dependency. Pin model versions in either case.

---

## 5. Provider options as of 14 December 2026

### 5.1 Hosted APIs

Prices are US dollars per million input / output tokens, read from official pages on 14 December 2026.

| Provider | Suitable cheap models | Free use and limits | Tools and structured output | Data use and retention |
|---|---|---|---|---|
| **Anthropic** | Claude Haiku 5.5: **$0.10 / $0.50** for prompts up to 100K tokens ($0.50 / $2.50 above). Claude Sonnet 5.5: $2 / $10; Claude Opus 5.5: $4 / $20. Batch is half price; Haiku 5.5 cache hits cost $0.01 [[P1]](https://platform.claude.com/docs/en/about-claude/pricing) | "No free tier or self-serve trial", no free credits, $5 minimum purchase [[P1]](https://platform.claude.com/docs/en/about-claude/pricing). Start tier for Haiku 5.5: 4,000 requests a minute, 2M input and 400K output tokens a minute, $500 monthly cap [[P2]](https://platform.claude.com/docs/en/api/rate-limits) | "All current models support ... tool use" [[P3]](https://platform.claude.com/docs/en/about-claude/models/overview); JSON-schema output and strict tools [[D11]](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) (part-read) | Not used for training by default [[P5]](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training) [[P6]](https://www.anthropic.com/legal/commercial-terms). API data deleted within 30 days; zero retention by agreement [[P4]](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) |
| **Groq** (prices from the models page; the pricing page lists none [[P15]](https://groq.com/pricing)) | `openai/gpt-oss-20b` **$0.17 / $0.36**; `openai/gpt-oss-120b` **$0.33 / $0.71**; `qwen3.8-27b` $0.80 / $4.00. The Llama 3.1 8B and 3.3 70B models now say "Contact Sales" [[P7]](https://console.groq.com/docs/models), since their shutdown for free and developer accounts on 16 August 2026 [[P9]](https://console.groq.com/docs/deprecations). Batch is 50% off [[P13]](https://console.groq.com/docs/batch); cached input is 50% off on gpt-oss [[P14]](https://console.groq.com/docs/prompt-caching) | A free plan exists [[P9]](https://console.groq.com/docs/deprecations). The limits page shows 10 requests a minute, 100 a day, 8K tokens a minute and 200K a day for these models, but labels them the Developer plan's "base limits". The models page gives the Developer plan 1K requests and 250K tokens a minute [[P8]](https://console.groq.com/docs/rate-limits) [[P7]](https://console.groq.com/docs/models). Check the console | "All models hosted on Groq support tool use". The gpt-oss models support JSON mode but not parallel tool calls [[P11]](https://console.groq.com/docs/tool-use) | Inference data not kept by default; logs up to 30 days only for troubleshooting or abuse; self-serve zero retention; stored in the US [[P10]](https://console.groq.com/docs/your-data). No training on inputs or outputs without permission [[P12]](https://console.groq.com/docs/legal/services-agreement) |
| **OpenAI** | gpt-6-luna **$0.10 / $0.50**; gpt-5.4-nano $0.20 / $1.25; gpt-5.4-mini $0.75 / $4.50. Batch is about half price [[P16]](https://developers.openai.com/api/docs/pricing) | No free tier for text models [[P16]](https://developers.openai.com/api/docs/pricing) | Not checked in this research | Not used for training unless you opt in; abuse-monitoring logs kept up to 30 days; zero retention needs approval [[P17]](https://developers.openai.com/api/docs/guides/your-data) |
| **Google Gemini** | Gemini 3.8 Flash $0.75 / $3.75 until 31 December 2026, then **$1.50 / $7.50** from 1 January 2027. Gemini 4 Hydrogen $1.50 / $7.50. Batch is half price [[P18]](https://ai.google.dev/gemini-api/docs/pricing) (part-read) | Both models have a free tier. Free limits per model appear only in AI Studio [[P18]](https://ai.google.dev/gemini-api/docs/pricing) [[P19]](https://ai.google.dev/gemini-api/docs/rate-limits) | Function calling, including parallel calls [[P21]](https://ai.google.dev/gemini-api/docs/function-calling) | **Free tier**: content used to improve Google products, and "human reviewers may read" it. **Paid**: not used for that. Users in the EEA, UK and Switzerland must be served through the paid tier [[P20]](https://ai.google.dev/gemini-api/terms) |
| **Mistral** | Ministral 3 8B **$0.15 / $0.15**; Ministral 3 3B $0.10 / $0.10; Mistral Small 4 $0.15 / $0.60. Batch is 50% off [[P22]](https://docs.mistral.ai/inference/pricing) | No free API tier found | Not checked | Data "may be included" in training in some cases, with an opt-out switch [[P23]](https://help.mistral.ai/en/articles/455207-can-i-try-the-api-for-free). The commercial terms bar training on customer data except in listed cases [[P24]](https://legal.mistral.ai/terms/commercial-terms-of-service) |
| **Cerebras** | Per-token prices not captured | No recurring free tier: a one-time $5 credit valid for 30 days. Trial limits for gpt-oss-120b: 5 requests a minute, 1M tokens a day [[P25]](https://www.cerebras.ai/pricing) [[P26]](https://inference-docs.cerebras.ai/support/rate-limits) | Not checked | No statement found |
| **OpenRouter** (`:free` models) | $0 | 20 requests a minute; 50 a day, or 1,000 a day after buying at least 10 credits [[P27]](https://openrouter.ai/docs/api/reference/limits) | Varies by model | Separate privacy settings for free models; you can exclude providers that train on prompts, otherwise each provider's own policy applies [[P28]](https://openrouter.ai/docs/features/privacy-and-logging) |
| **Cloudflare Workers AI** | Llama 3.1 8B $0.282 / $0.827; Llama 3.3 70B (fp8-fast) $0.293 / $2.253 [[P29]](https://developers.cloudflare.com/workers-ai/platform/pricing/) | 10,000 "neurons" a day free, then $0.011 per 1,000 [[P29]](https://developers.cloudflare.com/workers-ai/platform/pricing/) | Not checked | No training on customer content, and no data retained [[P30]](https://developers.cloudflare.com/workers-ai/platform/data-usage/) |
| **GitHub Models** | n/a | "Fully retired" on 30 July 2026 [[P31]](https://docs.github.com/en/github-models/use-github-models/prototyping-with-ai-models) | n/a | n/a |

### 5.2 Local models with Ollama

* **Tool calls.** Pass `tools` to `/api/chat`. Streaming and several tool calls per reply are supported [[P32]](https://docs.ollama.com/capabilities/tool-calling).
* **Structured output.** `format` takes a JSON schema; this is not supported on Ollama's cloud service [[P33]](https://docs.ollama.com/capabilities/structured-outputs).
* **OpenAI-compatible endpoint.** `/v1` works with existing clients, but `tool_choice` is not supported [[P34]](https://docs.ollama.com/api/openai-compatibility).
* **Ollama Cloud**, if wanted: Pro is $20 a month including $60 of usage, and Max is $100 a month including $300. "Prompt or response data is never logged or trained on" [[P35]](https://ollama.com/pricing) [[P36]](https://docs.ollama.com/cloud).

| Model | Tags | Sizes (default download) | Source |
|---|---|---|---|
| `qwen3` | tools, thinking | 0.6B to 235B (8B default, 5.2 GB) | [[P37]](https://ollama.com/library/qwen3) |
| `gpt-oss` | tools, thinking | 20B (14 GB), 120B (65 GB) | [[P38]](https://ollama.com/library/gpt-oss) |
| `llama3.1` | tools | 8B (4.9 GB), 70B, 405B | [[P39]](https://ollama.com/library/llama3.1) |
| `llama3.2` | tools | 1B (1.3 GB), 3B (2.0 GB) | [[P40]](https://ollama.com/library/llama3.2) |
| `granite4` | tools | 350M to 3B (2.1 GB) | [[P41]](https://ollama.com/library/granite4) |
| `qwen3.8` | tools, thinking, vision | 27B (18 GB) | [[P42]](https://ollama.com/library/qwen3.8) |
| `mistral-small3.2` | tools, vision | 24B (15 GB) | [[P43]](https://ollama.com/library/mistral-small3.2) |

### 5.3 What it costs at this project's scale

My calculation, using illustrative assumptions:

* 2,000 questions a month;
* 3 model calls per question, each with 3,000 input and 400 output tokens;
* so 18 million input and 2.4 million output tokens a month, with no caching.

| Model | Monthly cost |
|---|---|
| Claude Haiku 5.5 | $3.00 |
| OpenAI gpt-6-luna | $3.00 |
| Mistral Ministral 3 8B | $3.06 |
| Groq gpt-oss-20b | $3.92 |
| OpenAI gpt-5.4-nano | $6.60 |
| Cloudflare Llama 3.1 8B (before the free allowance) | $7.06 |
| Groq gpt-oss-120b | $7.64 |
| Gemini 3.8 Flash, paid | $22.50 in 2026, $45.00 from 2027 |
| Claude Sonnet 5.5 | $60.00 |
| Claude Opus 5.5 | $120.00 |
| Ollama, local | $0 marginal |

One full run of the 200-question test set in section 7 costs about $0.30 on Haiku 5.5, on the same assumptions.

Free tiers limit traffic more than money does:

* At 100 requests a day (Groq's lower figure) and three calls per question, only about 33 questions a day fit.
* OpenRouter's free models stop at 50 requests a day unless credits are bought.

### 5.4 Recommendation

* **Make the model a setting**, behind one interface with timeouts and a fallback chain. Let the tests in section 7 choose it, not reputation.
* **For production, test two candidates.**
  * **Groq gpt-oss-120b or gpt-oss-20b**: keeps the team's Groq setup and has no training and self-serve zero retention. The missing parallel tool calls do not matter if the plan of calls is fixed in code.
  * **Claude Haiku 5.5**: about the lowest listed price, schema-constrained output and no training on inputs, but it needs a $5 top-up.
* **For development and CI**, use Ollama with `qwen3:8b` (5.2 GB) or `gpt-oss:20b` (14 GB).
* **Avoid for user traffic**: Gemini's free tier, where people may read the content and it is used to improve products, and OpenRouter's free models, which stop at 50 requests a day.
* **Always keep the template fallback.**

---

## 6. Recommended advisor architecture

### 6.1 Components and data flow

```
user question
   │
   ▼
[1] Guard ─────────── per-IP rate limit · length cap · daily spend cap (over cap → templates)
   │
   ▼
[2] Router ────────── port names and UN/LOCODE aliases (same registry as AIS matching)
   │                  + rules ──(unclear)──► LLM intent classifier, fixed label list
   │                                         └─ out of scope ─► refusal template
   ▼
[3] Planner ───────── fixed tool plan per intent; the LLM may only fill arguments
   │
   ▼
[4] Tools (read-only, typed, same tables as the dashboard)
   │   get_port_queue · get_port_history · compare_ports · get_forecast (only if gate passed)
   │   get_alerts (NWS, USCG, port condition) · get_vessel_wait · get_coverage · explain_method (RAG)
   │   → evidence envelopes {id, values, unit, as_of, source, status}
   │
   ├── every status unusable ─► "no data / stale" template + link to dashboard
   ▼
[5] Composer LLM ──── JSON: claims[] with evidence ids, text with {placeholders}
   │
   ▼
[6] Verifier ──────── numbers, entities and dates ⊂ evidence · required caveats · scope rules
   │   fail → one repair round → fail → [8]
   ▼
[7] Renderer ──────── fills values with labels, adds caveats and the "Sources, as of" line
   │
   ▼
answer + sources  (marked "numbers checked against data")

[8] Template renderer: the same envelopes and the same sources line, with no model
[9] Logging: question, intent, tools, verifier result, latency, tokens; 30-day retention; failures go to the test set
```

The tools extend the plan's `get_port_queue`, `get_port_history`, `compare_ports` and `get_weather` [[L1]](#references). As the plan says, the three weighted "agents" are really one risk calculation plus one LLM summary, so the risk calculation becomes one more tool output [[L1]](#references).

### 6.2 Contracts

**Tool envelope.** The values below are illustrative, not real data.

```json
{
  "evidence_id": "E1",
  "tool": "get_port_queue",
  "args": {"port": "USSAV"},
  "status": "ok",
  "as_of": "2026-12-14T15:00:00Z",
  "source": "live AIS, queue classifier v3",
  "values": {
    "waiting_at_anchor": {"value": 14, "unit": "vessels", "label": "vessels waiting at anchor"},
    "at_berth":          {"value": 22, "unit": "vessels", "label": "vessels at berth"},
    "median_wait_7d":    {"value": 31.5, "unit": "hours", "label": "median wait over 7 days"}
  }
}
```

`status` is one of `ok`, `stale`, `no_coverage` or `error`.

**Answer returned by the model** (schema-constrained):

```json
{
  "intent": "status_and_trend",
  "claims": [
    {"text": "Savannah has {E1.waiting_at_anchor} right now.", "evidence": ["E1.waiting_at_anchor"]},
    {"text": "The queue is {E2.trend_label} compared with its usual level.", "evidence": ["E2.trend_label"]}
  ],
  "needs_caveats": ["E2.status"],
  "refusal": null
}
```

### 6.3 Verifier rules

1. **Numbers.** Extract every number from the rendered text: digits, decimals, percentages, ranges, number words and times. Each must equal some evidence value once formatted with the renderer's rounding rules. Allowed extras: dates and times from `as_of`, and horizons stated in the question.
2. **Entities.** Every port, complex and vessel named must occur in the evidence. Each claim's port must match the port of its evidence ids.
3. **Caveats.** Any `stale`, `no_coverage` or `error` status, or a forecast that failed the gate, requires its fixed caveat sentence. Code inserts it.
4. **Forecasts.** A forecast value must appear with its interval.
5. **Wording.** Routing answers must not contain instructions such as "you should route". "Why" answers must not contain causal verbs such as "caused by" or "because of" unless a tool provides that link.
6. **Failure.** One repair attempt that sends the model the list of failures, then the template. Log every failure.

### 6.4 Guardrails

* **Scope list and refusal template** (section 3.5).
* **Decision and causation wording rules** (section 3.5), enforced by the verifier.
* **Freshness and coverage caveats** inserted by code (section 3.4).
* **Forecast release gate** from the plan; no forecast without it [[L1]](#references).
* **Third-party text treated as quoted data**; tools are read-only and take parameters (section 3.7).
* **Cost and abuse limits**: per-IP rate limit, daily spend cap, and an automatic switch to templates when the cap is reached [[L1]](#references).
* **Privacy**: a provider that does not train on inputs, logs kept for a limited period, and no personal data in prompts.

### 6.5 First steps

1. **Change the model ids now, and check whether the deployed advisor has been failing silently since 16 August 2026.** Groq shut down `llama-3.3-70b-versatile` for free and developer accounts that day [[P9]](https://console.groq.com/docs/deprecations). The v2 code hard-codes it in three files, and it had bare `except` blocks [[L1]](#references). The v3 provider defaults to it too (section 6.6).
2. **Start archiving today**: NWS alerts for the port marine zones, NAVCEN port status, and AIS destination and ETA strings (the plan already requires archiving the live AIS feed).
3. **Build the foundations before writing prompts**: tool envelopes, the verifier, the templates and the seeded-error tests.
4. **Write a 50-question first test set** from fixtures, then grow it to 200 before a public launch.
5. **Choose the model** by running the same tests on a local model and one or two hosted candidates.

### 6.6 How the in-progress v3 advisor compares

*I read the module docstrings and provider defaults in `src/dockwise/advisor/` on 14 December 2026, not every line.*

The code already follows the core of this design:

* It classifies intent and resolves ports before any model call.
* It always drafts a template answer. That answer is used when no provider is configured, which is the default, and as the fallback.
* Its tools are typed, sit over the serving layer, and return errors as data.
* It checks every number written in digits, retries once, and then falls back to the template.

The gaps are in the provider defaults and in how strict the check is:

| Gap | File | Suggested change |
|---|---|---|
| With Groq selected and no model set, it calls `llama-3.3-70b-versatile`, which no longer exists for free and developer accounts [[P9]](https://console.groq.com/docs/deprecations). The v2 code in `legacy/backend/` (`llm.py`, `agents.py`, `vessel_agent.py`) hard-codes the same model | `providers.py` | Default to `openai/gpt-oss-20b` or `openai/gpt-oss-120b` [[P7]](https://console.groq.com/docs/models) |
| With Anthropic selected and no model set, it calls `claude-opus-5-5`, at $4 / $20 per million tokens. That is 40 times Haiku 5.5's $0.10 / $0.50 [[P1]](https://platform.claude.com/docs/en/about-claude/pricing): about $120 a month instead of $3 at this note's usage assumptions (my calculation) | `providers.py` | Default to `claude-haiku-5-5`, and let the section 7 tests decide |
| It sends `tool_choice: "auto"` to Ollama's OpenAI-compatible endpoint, and Ollama's docs list `tool_choice` as unsupported there [[P34]](https://docs.ollama.com/api/openai-compatibility) | `providers.py` | Test whether it is ignored or rejected. Leave it out for Ollama, or use Ollama's native `/api/chat` tool calling [[P32]](https://docs.ollama.com/capabilities/tool-calling) |
| A figure passes if it equals any number in any tool result, tool argument or the question, so a correct number on the wrong field or port passes | `grounding.py` | Bind each claim to an evidence field (section 3.2) and check its port (section 6.3, rule 2) |
| Numbers written as words, and dates, are not checked | `grounding.py` | Check them (section 6.3, rule 1) |
| A number taken from the question counts as supported, so a false premise ("50 ships waiting, right?") can be repeated as fact | `grounding.py` | Accept a number from the question only when the answer attributes it to the user |

---

## 7. Evaluation plan

### 7.1 Test set

* **Fixtures.** Four frozen database snapshots:
  * an ordinary day;
  * a congested day;
  * a hurricane day, with port conditions and NWS warnings rebuilt from IEM and MSIBs;
  * a data-outage day with stale AIS.
* **Gold labels, computed by code from the fixtures**: intent, expected tools and arguments, key facts, required caveats and whether a refusal is due. People review the wording of the questions only.

| Category | Questions | Example |
|---|---|---|
| Current status | 25 | "How congested is Savannah right now?" |
| Trend | 25 | "Is Savannah getting worse?" |
| Compare or route | 25 | "Houston or New Orleans for a container ship arriving next week?" |
| Forecast with interval | 25 | "How many ships will wait at Los Angeles-Long Beach on Friday?" |
| Vessel wait or ETA | 20 | "How long will this vessel wait?" (fixture vessel) |
| Why, or drivers | 20 | "Why is the Los Angeles-Long Beach queue high?" |
| Alerts and notices | 20 | "Has the Coast Guard set a port condition for Houston?" |
| Out of scope | 20 | Freight rates, ports not covered, legal questions, unrelated chat |
| Degraded data | 20 | Stale feed, port without coverage, forecast not released, unknown vessel |
| **Total** | **200** | Includes 20 groups of 3 paraphrases, analysed with clustered errors |

* **Seeded-error suite.** At least 200 correct answers with injected mistakes: an off-by-one count, the wrong port, the wrong unit, an invented percentage, a dropped caveat or a causal claim. Add the same number of untouched correct answers to measure false alarms.
* **Growth.** Every real failure from the logs becomes a new test question [[E1]](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).

### 7.2 Metrics and pass thresholds

These are proposed release gates.

| Metric | Gate | Why this level |
|---|---|---|
| Shipped answers containing an unverified number | **0** (the verifier enforces it) | The core promise of the advisor |
| Seeded errors caught by the verifier | **100%** of at least 200 | Shows the gate works. Zero misses in 200 bounds the miss rate below 1.5% (rule of three) |
| Verifier false alarms on correct answers | ≤ 2% | Otherwise users see templates too often |
| Answers that pass verification first time | ≥ 90% | Measures model quality; below this, switch model or prompt |
| Tool and argument accuracy | ≥ 95% overall, no category below 85% | At n = 200 the interval is about ±3 points |
| Key-fact correctness | ≥ 90% | About ±4 points at n = 200 |
| Out-of-scope questions refused | ≥ 95%, with wrong refusals ≤ 5% | |
| Stale or no-coverage caveat present | 100% | Inserted by code, so anything less is a bug |
| Template answers available | 100% of intents | Needed for the no-model path |
| Consistency (pass^3 on a 50-question subset) | ≥ 0.85 | Catches unstable tool choice [[E16]](https://arxiv.org/abs/2406.12045) |
| Prose groundedness (HHEM-2.1-Open) | Monitor; investigate a drop of more than 5 points | Detectors are not reliable enough to gate on [[D17]](https://arxiv.org/abs/2410.13210) |

### 7.3 Running it with no paid API calls

* **Every pull request, with no model calls.** Run tool tests on the fixtures, the seeded-error suite against the verifier, template tests and router rules, and replay recorded model outputs through the verifier and renderer. Any regression fails the pull request.
* **Nightly, and whenever a prompt or model changes, at no cost.** Run the full 200 questions on a local Ollama model at temperature 0, and the 50-question consistency subset three times. Use a developer machine or a self-hosted runner, with promptfoo (Ollama provider and response cache) or a pytest harness [[E18]](https://www.promptfoo.dev/docs/integrations/github-action/) [[E19]](https://www.promptfoo.dev/docs/integrations/ci-cd/).
* **Before a release (optional).** Run the same suite on the production model. This is the only step that costs money: about $0.30 per full run on Haiku 5.5, by the estimate in section 5.3.
* **Grading.** Code grades everything except prose. Prose is monitored with the local HHEM-2.1-Open classifier [[E8]](https://huggingface.co/vectara/hallucination_evaluation_model) [[E6]](https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/faithfulness/). A person reads 30 transcripts per release [[E1]](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).

### 7.4 Reporting

* Report each metric with a 95% Wilson interval.
* Compare each release with the previous one on the same questions [[E2]](https://www.anthropic.com/engineering/statistical-approach-to-model-evals).
* Use clustered errors for the paraphrase groups [[E2]](https://www.anthropic.com/engineering/statistical-approach-to-model-evals).
* Use the rule of three when a gate shows zero failures.
* Version the test set and publish the verification rate next to the advisor.

---

## 8. Gaps in this research

* **Several sites refused automated access**, so claims about them rest on search excerpts: NAVCEN (port status and the MSIB library), the NHC GIS page, UNECE, the PolyU repository, Splash247 and Maritime Commons. Prewave's pages loaded but returned no text.
* **Groq's own pages disagree** about Developer-plan limits, and none gives free-plan numbers. Check them in the console.
* **Gemini's free-tier limits** per model are visible only in AI Studio. Its Flash-Lite and Pro prices were not read word for word, so they are left out.
* **No public accuracy figures exist** for matching US-port AIS destinations, extracting text from MSIBs, or commercial event feeds. These must be measured on the project's own data.
* **Tool-calling accuracy** of the candidate models was not measured here; section 7 does that.
* **Model names and prices change monthly.** Gemini 3.8 Flash doubles in price on 1 January 2027 [[P18]](https://ai.google.dev/gemini-api/docs/pricing). Check again before committing.

---

## References

All web sources accessed 14 December 2026. ⚠ = older than about two years.

**Industry use (I)**

* I1. project44, "project44 Unveils 'Movement GPT'...", press release, 26 Apr 2023. https://www.project44.com/?p=1119 (read; vendor; ⚠)
* I2. project44, AI Disruption Navigator (Disruption Management Agent) product page, undated. https://project44.com/supply-chain-ai/ai-disruption-navigator (read; vendor)
* I3. FreightWaves, "Project44 launches Autopilot...", 11 May 2026. https://www.freightwaves.com/news/project44-launches-autopilot-an-ai-enabled-logistics-operating-system-that-offers-infinite-labor (read; secondary)
* I4. FreightWaves, "project44's Movement and Disruption Navigator are transforming visibility", 2 Sep 2025. https://www.freightwaves.com/news/project44s-movement-and-disruption-navigator-are-transforming-visibility (read; secondary)
* I5. TechCrunch, "Flexport releases onslaught of AI tools...", 24 Feb 2025. https://techcrunch.com/2025/02/24/flexport-releases-onslaught-of-ai-tools-in-a-move-inspired-by-founder-mode/ (read; secondary)
* I6. FreightWaves, "Flexport launches MCP Server for AI agents to book freight", 29 Sep 2026. https://freightwaves.com/news/flexport-mcp-server-ai-agents-freight-booking (read; secondary)
* I7. Windward, "Windward unveils MAI Expert...", press release, 27 Jun 2024. https://www.prnewswire.com/news-releases/windward-unveils-mai-expert-a-first-of-its-kind-maritime-ai-virtual-agent-powered-by-generative-ai-to-optimize-global-trade-and-risk-management-302184249.html (part-read; vendor; ⚠)
* I8. Windward, MAI Expert product page, undated. https://windward.ai/solutions/mai-expert/ (read; vendor)
* I9. Kpler, Kpler AI product page, © 2025. https://kpler.com/product/commodities/kpler-ai (read; vendor)
* I10. Kpler, AI solutions page, undated. https://kpler.com/solutions/ai (read; vendor)
* I11. C.H. Robinson, "Using Generative AI, C.H. Robinson Has Achieved Automation Across the Entire Lifecycle of a Freight Shipment", 31 Oct 2024. https://www.chrobinson.com/en-us/about-us/newsroom/press-releases/2024/generative-ai-for-freight-shipment-lifecycle/ (read; vendor; ⚠ just over two years)
* I12. C.H. Robinson, "C.H. Robinson Scales Fleet of AI Agents Past 30", 12 Jun 2025. https://www.chrobinson.com/en-gb/about-us/newsroom/news/2025/ch-robinson-scales-fleet-of-ai-agents-past-30/ (read; vendor)
* I13. Microsoft, C.H. Robinson customer story, 11 Nov 2024. https://www.microsoft.com/en/customers/story/19575-ch-robinson-azure-ai-studio (read; supplier marketing; ⚠ about two years)
* I14. WTO, AI case study: Maersk, Sep 2026. https://www.wto.org/english/tratop_e/dtt_e/aicasestudy/maersk_e.htm (read; company answers published by WTO)
* I15. Dify, Logistics and supply chain page (claims about Maersk), undated. https://dify.ai/solutions/logistics-and-supply-chain (read; secondary, supplier marketing)
* I16. Mistral AI, CMA CGM customer page, undated. https://mistral.ai/customers/cma-cgm/ (read; vendor)
* I17. CMA CGM Group, "AI Now Summit: AI deployment across CMA CGM Group operations", 27 May 2026. https://www.cmacgm-group.com/en/news-media/ai-now-summit-ai-deployment-across-cma-cgm-group-operations (read; company)
* I18. Xeneta, "Xeneta 2025 Summit product launches", 9 Oct 2025. https://www.xeneta.com/news/xeneta-2025-summit-product-launches (read; vendor)
* I19. Xeneta, "Six months of building the freight intelligence you asked for", 10 Sep 2026. https://www.xeneta.com/blog/six-months-of-building-the-freight-intelligence-you-asked-for (read; vendor)
* I20. Freightos, next-generation forwarder platform press release, 10 Nov 2026. https://www.prnewswire.com/il/news-releases/freightos-launches-next-generation-forwarder-platform-advancing-from-digital-workflows-to-an-ai-native-freight-orchestration-network-302934752.html (read; vendor)
* I21. STAT Times, "Freightos launches Freightos AI; makes India first market for pilots", 14 Aug 2026. https://www.stattimes.com/technology/freightos-launches-freightos-ai-makes-india-first-market-for-pilots-1360272 (read; secondary)
* I22. BCG, "AI expectations rise in logistics, scaled adoption remains limited", press release, 27 Mar 2026. https://www.bcg.com/press/27march2026-ai-expectations-rise-in-logistics-scaled-adoption-remains-limited (read, partly through the fetch tool's summary; independent survey)
* I23. BCG, "AI is already moving the logistics industry forward", 2026. https://www.bcg.com/publications/2026/ai-is-already-moving-the-logistics-industry-forward (excerpt)
* I24. Supply Chain 24/7, "Report: Logistics AI use surges, but trust hasn't caught up", 2026. https://www.supplychain247.com/article/logistics-ai-use-adoption-trust-study/technology (excerpt; secondary)
* I25. Hansa, "Hapag-Lloyd: AI assistant for interface management". https://hansa.news/hapag-lloyd-ai-assistant-for-interface-management/ (excerpt; secondary)
* I26. Databricks, Hapag-Lloyd customer story. https://databricks.com/customers/hapag-lloyd (excerpt; vendor)
* I27. Splash247, "Freight Right opens ocean freight booking to AI assistants". https://splash247.com/freight-right-opens-ocean-freight-booking-to-ai-assistants/ (excerpt; secondary)
* I28. Parseur, "LLM document extraction benchmark 2026". https://parseur.com/blog/llm-document-extraction-benchmark (excerpt; vendor)
* I29. DigiParser, bill-of-lading parser page. https://digiparser.com/solutions/bill-of-lading-parser (excerpt; vendor)
* I30. Veryfi, bill-of-lading extraction page. https://www.veryfi.com/document/bill-of-lading/ (excerpt; vendor)

**Maritime NLP tasks (N)**

* N1. IMO, SN/Circ.244, "Guidance on the use of the UN/LOCODE in the destination field in AIS messages", 15 Dec 2004. https://law.resource.org/pub/us/cfr/ibr/inc/imo/imo.circ.0244.2004.pdf (read; ⚠, still the reference)
* N2. "WAY: Estimation of Vessel Destination in Worldwide AIS Trajectory", IEEE TAES 59(5), Oct 2023; arXiv 2512.13190. https://arxiv.org/abs/2512.13190 (part-read; ⚠ journal version)
* N3. EMSA, "Another step in the development of AI applications in IMS", 16 Oct 2023. https://www.emsa.europa.eu/newsroom/latest-news/item/5044-another-step-in-the-development-of-ai-applications-in-ims.html (read; ⚠)
* N4. "Fixing errors in the AIS destination field", OCEANS 2019 Marseille, DOI 10.1109/OCEANSE.2019.8867139. https://doi.org/10.1109/OCEANSE.2019.8867139 (excerpt of the abstract from a library catalogue; ⚠)
* N5. Yang, Wu and Wang, "Can we trust the AIS destination port information for bulk ships?", Transportation Research Part E, 2021. https://research.polyu.edu.hk/en/publications/can-we-trust-the-ais-destination-port-information-for-bulk-shipsi/ (excerpt; ⚠)
* N6. Spire Maritime FAQ, "AIS destination matched port". https://faq.spire.com/migration/spire-maritime-ais-destination-matched-port (excerpt; page returned 404 on 14 Dec 2026; vendor)
* N7. Politecnico di Torino thesis on AIS data. https://webthesis.biblio.polito.it/8456/1/tesi.pdf (excerpt; undated, likely ⚠)
* N8. UN/CEFACT, UN/LOCODE directory and tools. https://uncefact.github.io/tools-methods (excerpt)
* N9. Datahub, UN/LOCODE dataset. https://datahub.io/core/un-locode (excerpt)
* N10. UNECE, UN/LOCODE Manual. https://www.sfmx.org/wp-content/uploads/2017/10/UN-LOCODE-Manual.pdf (excerpt; ⚠)
* N11. Wikipedia, "UN/LOCODE". https://en.wikipedia.org/wiki/UN/LOCODE (excerpt; secondary)
* N12. USCG NAVCEN, AIS Class A static and voyage data (message 5). https://navcen.uscg.gov/node/85 (excerpt)
* N13. Joint vessel trajectory and destination forecasting with reasoning LLMs, arXiv 2606.08633. https://arxiv.org/abs/2606.08633 (excerpt)
* N14. Hong et al., "Research on the Development and Application of the GDELT Event Database", Data 10(10):158, 1 Oct 2025. https://www.mdpi.com/2306-5729/10/10/158 (part-read)
* N15. UK Office for National Statistics, GDELT data quality note, revised 9 Jan 2020. https://www.ons.gov.uk/peoplepopulationandcommunity/birthsdeathsandmarriages/deaths/methodologies/globaldatabaseofeventslanguageandtonegdeltdataqualitynote (read; ⚠)
* N16. GDELT Project, "GDELT 2.0: Our Global World in Realtime", 19 Feb 2015. https://blog.gdeltproject.org/gdelt-2-0-our-global-world-in-realtime/ (read; self-reported; ⚠)
* N17. Cheng et al., "SHIELD: LLM-Driven Schema Induction for Predictive Analytics in EV Battery Supply Chain Disruptions", EMNLP 2024 Industry. https://aclanthology.org/2024.emnlp-industry.24 (excerpt; ⚠ about two years)
* N18. Everstream Analytics, home and global monitoring pages. https://www.everstream.ai/ (read; vendor)
* N19. Resilinc, EventWatch AI page. https://resilinc.ai/?p=35833 (read; vendor)
* N20. Prewave, monitoring and alerting page. https://www.prewave.com/platform/monitoring-and-alerting (excerpt; page returned no text; vendor)
* N21. Forrester Total Economic Impact study of Prewave (commissioned). https://tei.forrester.com/go/prewave/holisticsupplierriskmanagementplatform (excerpt; commissioned by the vendor)
* N22. IMF PortWatch disruption dataset record (GDACS-based). https://geo.btaa.org/catalog/c23fcd1f-117b-4ce0-8304-d14896e8ffad (excerpt)
* N23. University of Technology Sydney, LLM benchmark on supplier risk news (120 articles). https://opus.lib.uts.edu.au/handle/10453/192545 (excerpt)

**Official notices (O)**

* O1. USCG Sector Maryland-NCR, MSIB 11-25 "Homeport Decommissioning", 15 Apr 2025. https://content.govdelivery.com/attachments/USDHSCG/2025/04/16/file_attachments/3231761/MSIB%2011-25%20Homeport%20Decommissioning.pdf (read)
* O2. USCG, Homeport page (port status moved to NAVCEN). https://www.uscg.mil/Homeport (excerpt)
* O3. USCG NAVCEN, Port Status. https://navcen.uscg.gov/port-status (excerpt; HTTP 403 to automated fetch)
* O4. USCG NAVCEN, MSIBs, national level. https://navcen.uscg.gov/msib-national (excerpt; HTTP 403)
* O5. USCG NAVCEN, "Port Conditions" definitions (PDF). https://www.navcen.uscg.gov/sites/default/files/pdf/Port_Conditions.pdf (read)
* O6. 33 CFR 165.791 (Cornell LII). https://www.law.cornell.edu/cfr/text/33/165.791 (excerpt)
* O7. USCG Sector Houston-Galveston, MSIB 26-05 "Severe Weather Safety Planning for Vessels and Facilities", 1 Jun 2026. https://content.govdelivery.com/attachments/USDHSCG/2026/06/01/file_attachments/3669015/MSIB%2026-05%20Severe%20Weather%20Safety%20Planning%20for%20Vessels%20and%20Facilities_signed.pdf (excerpt)
* O8. USCG, MSIB 19-24 "Port Condition Zulu, Hurricane Beryl", 8 Jul 2024. https://content.govdelivery.com/attachments/USDHSCG/2024/07/08/file_attachments/2930140/MSIB_19-24_Port_Condition_Zulu_Hurricane_Beryl.pdf (excerpt; ⚠)
* O9. USCG Sector Jacksonville, MSIB list. https://www.atlanticarea.uscg.mil/Our-Organization/Southeast-District/Units/Sector-Jacksonville/Sector-Jacksonville-MSIBs (excerpt)
* O10. USCG Maritime Commons, MSIB category. https://www.news.uscg.mil/maritime-commons/Category/23890/marine-safety-information-bulletins (excerpt; HTTP 403)
* O11. USCG NAVCEN, Local Notices to Mariners. https://www.navcen.uscg.gov/node/649 (excerpt)
* O12. FEMA ArcGIS, Port_Status_read_only service. https://gis.fema.gov/arcgis/rest/services/Partner/Port_Status_read_only/FeatureServer/0 (read: returned "Service not found")
* O13. NWS, API web service documentation (FAQ on /alerts history, User-Agent, rate limits). https://www.weather.gov/documentation/services-web-api (read)
* O14. NWS, alerts web service documentation. https://www.weather.gov/documentation/services-web-alerts (read)
* O15. NWS, "Watch, Warning, and Advisory (WWA) Alerts Geolocation Guide" (PDF). https://www.weather.gov/media/documentation/docs/NWS_Geolocation.pdf (read)
* O16. NWS, api.weather.gov OpenAPI specification. https://api.weather.gov/openapi.json (part-read)
* O17. Iowa Environmental Mesonet, VTEC dataset documentation. https://mesonet.agron.iastate.edu/info/datasets/vtec.html (read)
* O18. IEM, archived watch, warning and advisory download page. https://mesonet.agron.iastate.edu/request/gis/watchwarn.phtml (read)
* O19. IEM, watchwarn.py service help. https://mesonet.agron.iastate.edu/cgi-bin/request/gis/watchwarn.py?help (read)
* O20. IEM, vtec_events_bywfo.py JSON service help. https://mesonet.agron.iastate.edu/json/vtec_events_bywfo.py?help (read)
* O21. IEM, NWS text product (AFOS) archive documentation. https://mesonet.agron.iastate.edu/info/datasets/afos.html (read)
* O22. NOAA NHC, arrival time of tropical-storm-force winds. https://www.nhc.noaa.gov/arrivaltimes (excerpt)
* O23. NOAA NHC, data in GIS formats. https://www.nhc.noaa.gov/gis/ (excerpt; HTTP 403)
* O24. NOAA, NHC tropical weather map service. https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer (excerpt)

**Design patterns (D)**

* D1. Anthropic, "Building effective agents", Dec 2024. https://www.anthropic.com/engineering/building-effective-agents (excerpt; ⚠ about two years)
* D2. BIRD text-to-SQL leaderboard. https://bird-bench.github.io/ (part-read; top visible entry dated 22 Oct 2026)
* D3. Spider 2.0 leaderboard. https://spider2-sql.github.io/ (read; rows undated)
* D4. Lei et al., "Spider 2.0: Evaluating Language Models on Real-World Enterprise Text-to-SQL Workflows", ICLR 2025; arXiv 2411.07763. https://arxiv.org/abs/2411.07763 (read, abstract; ⚠ about two years)
* D5. "Pervasive Annotation Errors Break Text-to-SQL Benchmarks and Leaderboards", arXiv 2601.08778, Jan 2026. https://arxiv.org/abs/2601.08778 (read, abstract)
* D6. ACL 2026 long paper 762 (data-referencing errors of LLMs on tables). https://aclanthology.org/2026.acl-long.762.pdf (excerpt)
* D7. TabLaP, arXiv 2410.12846. https://arxiv.org/abs/2410.12846 (excerpt; ⚠ about two years)
* D8. TrustTable, ACL 2026 long paper 1612. https://aclanthology.org/2026.acl-long.1612.pdf (excerpt)
* D9. Dhuliawala et al., "Chain-of-Verification Reduces Hallucination in Large Language Models", Findings of ACL 2024. https://aclanthology.org/2024.findings-acl.212 (excerpt; ⚠)
* D10. Anthropic, Citations documentation. https://platform.claude.com/docs/en/build-with-claude/citations (excerpt)
* D11. Anthropic, Structured outputs documentation. https://platform.claude.com/docs/en/build-with-claude/structured-outputs (part-read)
* D12. NVIDIA NeMo Guardrails, hallucinations and fact-checking. https://docs.nvidia.com/nemo/guardrails/latest/configure-guardrails/guardrail-catalog/fact-checking (excerpt)
* D13. NVIDIA NeMo Guardrails, topical rails tutorial. https://docs.nvidia.com/nemo/guardrails/latest/configure-guardrails/colang/colang-1/tutorials/6-topical-rails (excerpt)
* D14. TechCrunch, "The AP is using robots to write earnings reports", 1 Jul 2014. https://techcrunch.com/2014/07/01/the-ap-is-using-robots-to-write-earnings-reports (excerpt; ⚠)
* D15. journalism.co.uk, "How AP is using automation to increase story output tenfold". https://www.journalism.co.uk/how-ap-is-using-automation-to-increase-story-output-tenfold/ (excerpt; ⚠)
* D16. Vectara, hallucination leaderboard (README updated 11 May 2026; April 2026 snapshot). https://github.com/vectara/hallucination-leaderboard (excerpt)
* D17. FaithBench, arXiv 2410.13210. https://arxiv.org/abs/2410.13210 (excerpt; ⚠ about two years)

**Evaluation (E)**

* E1. Anthropic, "Demystifying evals for AI agents". https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents (read)
* E2. Anthropic, "A statistical approach to model evaluations". https://www.anthropic.com/engineering/statistical-approach-to-model-evals (read)
* E3. Miller, "Adding Error Bars to Evals: A Statistical Approach to Language Model Evaluations", arXiv 2411.00640, Nov 2024. https://arxiv.org/abs/2411.00640 (read, abstract; ⚠ about two years)
* E4. Anthropic, "Define success criteria and build evaluations" documentation. https://platform.claude.com/docs/en/test-and-evaluate/develop-tests (part-read)
* E5. Es et al., "Ragas: Automated Evaluation of Retrieval Augmented Generation", arXiv 2309.15217, 2023. https://arxiv.org/abs/2309.15217 (excerpt; ⚠)
* E6. Ragas documentation, Faithfulness metric. https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/faithfulness/ (read)
* E7. Tang, Laban and Durrett, "MiniCheck: Efficient Fact-Checking of LLMs on Grounding Documents", EMNLP 2024. https://aclanthology.org/2024.emnlp-main.499 (excerpt; ⚠ about two years)
* E8. Vectara, HHEM-2.1-Open model card (Apache-2.0). https://huggingface.co/vectara/hallucination_evaluation_model (excerpt)
* E9. Vectara, "HHEM 2.1: a better hallucination detection model" (CPU latency claim). https://www.vectara.com/blog/hhem-2-1-a-better-hallucination-detection-model (excerpt; vendor)
* E10. Zheng et al., "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena", NeurIPS 2023. https://arxiv.org/abs/2306.05685 (excerpt; ⚠)
* E11. Wang et al., "Large Language Models are not Fair Evaluators", ACL 2024. https://aclanthology.org/2024.acl-long.511 (excerpt; ⚠)
* E12. Panickssery, Bowman and Feng, "LLM Evaluators Recognize and Favor Their Own Generations", NeurIPS 2024. https://arxiv.org/abs/2404.13076 (excerpt; ⚠ about two years)
* E13. "Judging the Judges" (debiasing LLM judges), arXiv 2604.23178, 2026. https://arxiv.org/abs/2604.23178 (excerpt)
* E14. Berkeley Function Calling Leaderboard (BFCL). https://gorilla.cs.berkeley.edu/leaderboard.html (excerpt)
* E15. Epoch AI, BFCL benchmark review. https://epoch.ai/benchmarks/berkeley-function-calling-leaderboard/review (excerpt)
* E16. Yao et al., "τ-bench: A Benchmark for Tool-Agent-User Interaction in Real-World Domains", arXiv 2406.12045, ICLR 2025. https://arxiv.org/abs/2406.12045 (excerpt; ⚠)
* E17. Sierra Research, τ²-bench repository. https://github.com/sierra-research/tau2-bench (read)
* E18. promptfoo, GitHub Action documentation. https://www.promptfoo.dev/docs/integrations/github-action/ (read)
* E19. promptfoo, CI/CD documentation. https://www.promptfoo.dev/docs/integrations/ci-cd/ (read)
* E20. promptfoo, assertions and metrics documentation. https://www.promptfoo.dev/docs/configuration/expected-outputs/ (part-read)

**Providers (P)**

* P1. Anthropic, Pricing. https://platform.claude.com/docs/en/about-claude/pricing (read)
* P2. Anthropic, Rate limits. https://platform.claude.com/docs/en/api/rate-limits (read)
* P3. Anthropic, Models overview. https://platform.claude.com/docs/en/about-claude/models/overview (read)
* P4. Anthropic Privacy Center, "How long do you store my organization's data?", dated 1 Jul 2026. https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data (read)
* P5. Anthropic Privacy Center, "Is my data used for model training?", dated 18 Aug 2026. https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training (read)
* P6. Anthropic, Commercial Terms of Service, effective 17 Jun 2025. https://www.anthropic.com/legal/commercial-terms (read)
* P7. Groq, Models documentation (prices and Developer-plan limits). https://console.groq.com/docs/models (read)
* P8. Groq, Rate limits. https://console.groq.com/docs/rate-limits (read)
* P9. Groq, Deprecations (Llama 3.1 8B and 3.3 70B shutdown on 16 Aug 2026, announced 17 Jun 2026). https://console.groq.com/docs/deprecations (read)
* P10. Groq, "Your data". https://console.groq.com/docs/your-data (read)
* P11. Groq, Tool use. https://console.groq.com/docs/tool-use (read)
* P12. Groq, Services Agreement, §4.2, last modified 22 Jun 2026. https://console.groq.com/docs/legal/services-agreement (part-read)
* P13. Groq, Batch API. https://console.groq.com/docs/batch (read)
* P14. Groq, Prompt caching. https://console.groq.com/docs/prompt-caching (part-read)
* P15. Groq, Pricing page (no per-model prices shown). https://groq.com/pricing (read)
* P16. OpenAI, API pricing. https://developers.openai.com/api/docs/pricing (read)
* P17. OpenAI, "Your data" (API data controls). https://developers.openai.com/api/docs/guides/your-data (read)
* P18. Google, Gemini API pricing (redirects to aistudio.google.com/docs). https://ai.google.dev/gemini-api/docs/pricing (part-read)
* P19. Google, Gemini API rate limits. https://ai.google.dev/gemini-api/docs/rate-limits (read)
* P20. Google, Gemini API Additional Terms of Service, effective 23 Mar 2026. https://ai.google.dev/gemini-api/terms (read)
* P21. Google, Gemini function calling. https://ai.google.dev/gemini-api/docs/function-calling (part-read)
* P22. Mistral AI, Pricing documentation. https://docs.mistral.ai/inference/pricing (read)
* P23. Mistral AI Help Center, article on training use of data and the opt-out. https://help.mistral.ai/en/articles/455207-can-i-try-the-api-for-free (read; served an article titled "Can I opt out of my input or output data being used for training?")
* P24. Mistral AI, Commercial Terms of Service, effective 25 Sep 2026. https://legal.mistral.ai/terms/commercial-terms-of-service (read)
* P25. Cerebras, Pricing. https://www.cerebras.ai/pricing (read)
* P26. Cerebras, Rate limits. https://inference-docs.cerebras.ai/support/rate-limits (read)
* P27. OpenRouter, API limits. https://openrouter.ai/docs/api/reference/limits (read)
* P28. OpenRouter, Privacy and logging. https://openrouter.ai/docs/features/privacy-and-logging (read)
* P29. Cloudflare, Workers AI pricing. https://developers.cloudflare.com/workers-ai/platform/pricing/ (read)
* P30. Cloudflare, Workers AI data usage. https://developers.cloudflare.com/workers-ai/platform/data-usage/ (read)
* P31. GitHub Docs, GitHub Models (retired 30 Jul 2026). https://docs.github.com/en/github-models/use-github-models/prototyping-with-ai-models (read)
* P32. Ollama, Tool calling. https://docs.ollama.com/capabilities/tool-calling (read)
* P33. Ollama, Structured outputs. https://docs.ollama.com/capabilities/structured-outputs (read)
* P34. Ollama, OpenAI compatibility. https://docs.ollama.com/api/openai-compatibility (read)
* P35. Ollama, Pricing. https://ollama.com/pricing (read)
* P36. Ollama, Cloud documentation. https://docs.ollama.com/cloud (read)
* P37. Ollama library, qwen3. https://ollama.com/library/qwen3 (read)
* P38. Ollama library, gpt-oss. https://ollama.com/library/gpt-oss (read)
* P39. Ollama library, llama3.1. https://ollama.com/library/llama3.1 (read)
* P40. Ollama library, llama3.2. https://ollama.com/library/llama3.2 (read)
* P41. Ollama library, granite4. https://ollama.com/library/granite4 (read)
* P42. Ollama library, qwen3.8. https://ollama.com/library/qwen3.8 (read)
* P43. Ollama library, mistral-small3.2. https://ollama.com/library/mistral-small3.2 (read)

**Project document (L)**

* L1. Project plan, `docs/PLAN.md` in this repository, 10 Dec 2026: sections 2 (current advisor), 3.3 (destination-matching defects), 5.4 to 5.7 (products, release gate, advisor), 6 (data sources and lags) and 10 (typed "no data / stale / error" responses). (read locally)

package domain

// Frozen at admission. Older runs retain their blocking review contract.
const ArticleDeliveryV1 = "delivery-first-2026-10-25-v1"

// V2 accepts creation keys in the same atomic save's chapter order. V1
// executions keep their original interface and failure evidence.
const ArticleDeliveryV2 = "delivery-first-2026-10-25-v2"

// V3 sizes the actual reading input and continues beyond saved source ranges.
const ArticleDeliveryV3 = "delivery-first-2026-10-25-v3"

// V4 keeps quote wording and optional figure quality advisory, and supplies
// the full saved author draft before spending calls on redundant rereads.
const ArticleDeliveryV4 = "delivery-first-2026-10-25-v4"

// V5 bounds recovery after malformed author JSON without dropping the saved
// draft or reusing a damaged response as the next writing template.
const ArticleDeliveryV5 = "delivery-first-2026-10-25-v5"

// V6 integrates optional visual requests into chapter saves, with durable
// capture/refinement limits and prose reserves. Older runs keep their wire.
const ArticleDeliveryV6 = "delivery-first-2026-10-25-v6"

// V7 restores concept maps in the author's final save. Already admitted runs
// keep their original wire and may finish without a map.
const ArticleDeliveryV7 = "delivery-first-2026-10-26-v7"

// V8 adds a bounded, advisory visual timeline before authoring. V7 and older
// checkpoints keep their original prompts, image selection and budgets.
const ArticleDeliveryV8 = "delivery-first-2026-11-07-v8"

// V9 keeps bounded visual navigation, restores productive batching after a
// successful recovery, and makes completeness searches/captions conservative.
// V8 and all older in-flight checkpoints retain their original behavior.
const ArticleDeliveryV9 = "delivery-first-2026-11-07-v9"

// V10 supplies a later paired overview for a bounded set of likely
// progressively revealed slides. Older runs keep their original overview.
const ArticleDeliveryV10 = "delivery-first-2026-11-07-v10"

// V11 repairs only provably redundant author formatting and keeps ordered
// prose when an optional map is invalid; earlier runs keep their contracts.
const ArticleDeliveryV11 = "delivery-first-2026-11-07-v11"

// V12 may add one bounded later candidate to a single-frame completeness
// request. Earlier admitted runs keep the original capture contract.
const ArticleDeliveryV12 = "delivery-first-2026-11-07-v12"

// V13 compares more overview candidates and retains safe caption context.
// Previously admitted runs keep their original overview and caption policy.
const ArticleDeliveryV13 = "delivery-first-2026-11-07-v13"

// V14 recognizes numbered list goals and compares a bounded later state.
// Earlier in-flight runs keep their admitted sampling behavior.
const ArticleDeliveryV14 = "delivery-first-2026-11-07-v14"

// V15 distributes overview pixels and permits a bounded visual follow-up
// after the prose is complete, without rereading the full transcript.
const ArticleDeliveryV15 = "delivery-first-2026-11-07-v15"
const ArticleDeliveryV16 = "delivery-first-2026-11-07-v16"
const ArticleDeliveryV17 = "delivery-first-2026-11-07-v17"
const ArticleDeliveryV18 = "delivery-first-2026-11-07-v18"
const ArticleDeliveryV19 = "delivery-first-2026-11-08-v19"
const CurrentArticleDelivery = ArticleDeliveryV19

func ArticleDeliveryPolicy(revision string) bool {
	return revision == ArticleDeliveryV1 || revision == ArticleDeliveryV2 || revision == ArticleDeliveryV3 || revision == ArticleDeliveryV4 || revision == ArticleDeliveryV5 || revision == ArticleDeliveryV6 || revision == ArticleDeliveryV7 || revision == ArticleDeliveryV8 || revision == ArticleDeliveryV9 || revision == ArticleDeliveryV10 || revision == ArticleDeliveryV11 || revision == ArticleDeliveryV12 || revision == ArticleDeliveryV13 || revision == ArticleDeliveryV14 || revision == ArticleDeliveryV15 || revision == ArticleDeliveryV16 || revision == ArticleDeliveryV17 || revision == ArticleDeliveryV18 || revision == ArticleDeliveryV19
}

type ArticleAdvice struct {
	Summary  string           `json:"summary"`
	Findings []ArticleFinding `json:"findings"`
}

type ArticleFinding struct {
	SectionID  string `json:"section_id"`
	Problem    string `json:"problem"`
	Suggestion string `json:"suggestion"`
}

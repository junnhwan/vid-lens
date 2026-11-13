import { Sparkles, X } from "lucide-react"
import { useMemo, useState } from "react"
import { SAMPLE_LINKS } from "../data/catalog"
import { CONCEPT_BY_ID } from "../data/concepts"
import { uid } from "../domain/notes"
import { inferGoalConcepts } from "../domain/selectors"
import type { Notebook } from "../domain/types"
import { parseLinks } from "../domain/youtube"
import { go, paths } from "../state/router"
import { useStore } from "../state/store"
import { useUI } from "../state/ui"
import { Modal } from "../ui/overlays"
import { LinkList } from "./LinkList"

export function CreateNotebook({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { dispatch } = useStore()
  const ui = useUI()
  const [title, setTitle] = useState("")
  const [goal, setGoal] = useState("")
  const [links, setLinks] = useState("")
  const parsed = useMemo(() => parseLinks(links), [links])
  const ok = parsed.filter((p) => p.status === "ok")
  const concepts = useMemo(() => inferGoalConcepts(`${title} ${goal}`), [title, goal])

  const reset = () => {
    setTitle("")
    setGoal("")
    setLinks("")
  }

  const create = () => {
    const now = Date.now()
    const id = uid("nb")
    const nb: Notebook = {
      id,
      title: title.trim(),
      goal: goal.trim(),
      goalConcepts: concepts,
      createdAt: now,
      updatedAt: now,
      sources: [],
      selected: [],
      merged: [],
      threads: [],
      activeThread: null,
      notes: [{ id: uid("note"), title: "学习笔记", blocks: [], updatedAt: now }],
      activeNote: "",
      dismissed: [],
      marks: {},
      routeOverrides: {},
      curated: false,
    }
    nb.activeNote = nb.notes[0].id
    dispatch({ type: "createNotebook", nb })
    if (ok.length) dispatch({ type: "addSources", nbId: id, items: ok.map((p) => ({ youtubeId: p.youtubeId! })), now })
    ui.toast(ok.length ? `已创建，${ok.length} 条视频开始逐条准备` : "已创建笔记本，随时可以添加视频")
    reset()
    onClose()
    go(paths.notebook(id))
  }

  return (
    <Modal open={open} onClose={onClose} label="新建笔记本" width={660}>
      <div className="cn">
        <header className="cn__head">
          <div>
            <h2 className="cn__title">新建笔记本</h2>
            <p className="muted">一个想弄懂的主题，一个学习目标，几条视频。视频可以稍后再加。</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </header>
        <label className="cn__field">
          <span className="cn__label">
            <i>1</i>主题
          </span>
          <input
            className="input cn__name"
            value={title}
            autoFocus
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例如：弄懂扩散模型 / 现代大模型的位置编码"
          />
        </label>
        <label className="cn__field">
          <span className="cn__label">
            <i>2</i>学习目标
            <em>用来判断资料的缺口、推荐补充视频</em>
          </span>
          <textarea
            className="textarea"
            rows={2}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="想弄懂到什么程度？例如：能讲清 RoPE 为什么能表示相对位置，了解 KV Cache 怎样加速推理。"
          />
          {concepts.length > 0 && (
            <span className="cn__concepts">
              <Sparkles size={13} /> 识别出的知识点：
              {concepts.map((c) => (
                <span key={c} className="tag tag--line">
                  {CONCEPT_BY_ID[c].name}
                </span>
              ))}
            </span>
          )}
        </label>
        <div className="cn__field">
          <span className="cn__label">
            <i>3</i>YouTube 链接
            <em>可一次粘贴多条，任意分隔</em>
            <button type="button" className="btn btn--ghost btn--xs cn__sample" onClick={() => setLinks(SAMPLE_LINKS.join("\n"))}>
              填入示例链接
            </button>
          </span>
          <textarea
            className="textarea mono cn__links"
            rows={4}
            value={links}
            onChange={(e) => setLinks(e.target.value)}
            placeholder={"https://www.youtube.com/watch?v=…\nhttps://youtu.be/…"}
          />
          <LinkList parsed={parsed} />
        </div>
        <footer className="cn__foot">
          <span className="muted">
            {ok.length > 0 ? `视频会逐条准备：读取信息 → 转写字幕 → 查看画面 → 提炼知识点` : "也可以先建好笔记本，之后再粘贴链接"}
          </span>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn btn--ink" disabled={!title.trim()} onClick={create}>
            {ok.length ? `创建并准备 ${ok.length} 条视频` : "创建笔记本"}
          </button>
        </footer>
      </div>
    </Modal>
  )
}

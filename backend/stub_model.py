"""Deterministic stub implementation of the model layer for Role B standalone dev & CI tests."""

from __future__ import annotations

from typing import Callable, Optional

from model.schemas import (
    Analysis,
    DifficultPoint,
    Document,
    GlossaryItem,
    KeyTerm,
    Outline,
    OutlineSection,
    QuizItem,
    SectionSummary,
    StructureItem,
    Summary,
    TranslatedSection,
    Translation,
    TranslationItem,
)

STUB_TERM_MAP = {
    "Process Control Block": "进程控制块",
    "Context Switch": "上下文切换",
    "Process": "进程",
}


def stub_translate(
    doc: Document,
    target_langs: list[str],
    progress_cb: Optional[Callable[[str], None]] = None,
) -> Translation:
    items: list[TranslationItem] = []
    for lang in target_langs:
        if progress_cb:
            progress_cb(f"{lang}: 1/1 sections")
        sections: list[TranslatedSection] = []
        glossary: list[GlossaryItem] = []
        for s in doc.sections:
            text = s.content_md
            if lang == "zh":
                for en_term, zh_term in STUB_TERM_MAP.items():
                    if en_term in text:
                        text = text.replace(en_term, f"{zh_term}（{en_term}）", 1)
                        text = text.replace(en_term, zh_term)
                        glossary.append(GlossaryItem(src=en_term, tgt=zh_term, lang="zh"))
            sections.append(
                TranslatedSection(
                    id=s.id,
                    heading=f"[{lang.upper()}] {s.heading}",
                    content_md=text,
                )
            )
        dedup_glossary = list({g.src: g for g in glossary}.values())
        items.append(TranslationItem(lang=lang, sections=sections, glossary=dedup_glossary))
    return Translation(target_langs=target_langs, items=items)


def stub_summarize(doc: Document, helper_lang: str = "zh") -> Summary:
    return Summary(
        executive_summary=f"本文档《{doc.title}》共含 {len(doc.sections)} 个核心小节，系统梳理了关键概念与推导。",
        key_points=[
            f"核心章节：{s.heading}" for s in doc.sections[:5]
        ] or ["提取文档核心要点"],
        section_summaries=[
            SectionSummary(
                id=s.id,
                heading=s.heading,
                summary=f"概述 {s.heading} 的核心定义与关键结论。",
            )
            for s in doc.sections
        ],
    )


def stub_analyze(doc: Document, helper_lang: str = "zh") -> Analysis:
    first_id = doc.sections[0].id if doc.sections else "sec-1"
    second_id = doc.sections[-1].id if doc.sections else "sec-1"
    return Analysis(
        helper_lang=helper_lang,
        structure=[
            StructureItem(id=s.id, heading=s.heading, level=s.level, purpose="建立本节概念与形式化表述")
            for s in doc.sections
        ],
        key_terms=[
            KeyTerm(
                term="Process Control Block",
                translation="进程控制块",
                definition="操作系统内核用于维护进程状态与上下文的数据结构。",
                context=f"见章节 {first_id}",
            ),
            KeyTerm(
                term="Context Switch",
                translation="上下文切换",
                definition="保存当前进程寄存器并恢复下一运行进程状态的操作。",
                context=f"见章节 {first_id}",
            ),
        ],
        difficult_points=[
            DifficultPoint(
                point="区分静态代码结构与动态执行上下文开销",
                reason="抽象数据结构与底层硬件寄存器切换跨越两个抽象层。",
                prerequisite="计算机组成原理：CPU 寄存器与中断机制",
            )
        ],
        suggested_study_order=[f"阅读 {s.id} ({s.heading})" for s in doc.sections],
        outline=Outline(
            objectives=["掌握核心术语的中英精确定义", "理解关键公式与状态演化逻辑"],
            sections=[
                OutlineSection(id=s.id, title=s.heading, points=["核心定义", "推导与应用示例"])
                for s in doc.sections
            ],
        ),
        quiz=[
            QuizItem(
                question=f"Which section primarily introduces '{doc.sections[0].heading}'?" if doc.sections else "Sample question?",
                options=[
                    doc.sections[0].heading if doc.sections else "Section 1",
                    "Appendix Z",
                    "Bibliography",
                    "Preface",
                ],
                answer_index=0,
                explanation="对应文档首节的核心主题定义。",
                source_ref=first_id,
            ),
            QuizItem(
                question="Why must formulas and code blocks remain intact during academic translation?",
                options=[
                    "To preserve formal mathematical and syntactic equivalence",
                    "To increase file size",
                    "To skip parsing",
                    "None of the above",
                ],
                answer_index=0,
                explanation="数学符号与代码标识符具有严格形式化语义，改写会破坏等价性。",
                source_ref=second_id,
            ),
            QuizItem(
                question="What data structure stores a process's saved register state during a context switch?",
                options=["Process Control Block (PCB)", "File Allocation Table", "DNS Cache", "Frame Buffer"],
                answer_index=0,
                explanation="PCB 负责记录进程寄存器上下文、状态与调度信息。",
                source_ref=first_id,
            ),
        ],
    )

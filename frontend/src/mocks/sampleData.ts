import type { DocumentDetailResponse } from "../types/contract";

export const MOCK_DOCUMENT_DETAIL: DocumentDetailResponse = {
  document: {
    id: "doc_mock_os05",
    title: "Lecture 5: Operating Systems & Process Scheduling",
    source_lang: "en",
    mime_type: "application/pdf",
    sections: [
      {
        id: "sec-1",
        level: 1,
        heading: "1. Program vs Process",
        content_md:
          "A **Program** is a passive entity stored on disk (executable file), whereas a **Process** is an active instance in execution with its own **Process Control Block** [1].",
      },
      {
        id: "sec-2",
        level: 1,
        heading: "2. Turnaround Time Formula",
        content_md:
          "Average turnaround time across $n$ processes is $\\bar{T} = \\frac{1}{n}\\sum_{i=1}^{n}(C_i - A_i)$.\n\n```c\nint pid = fork();\n```",
      },
    ],
    meta: {
      filename: "FIT1047_Week5_Processes.pdf",
      uploaded_at: "2026-12-05T04:00:00Z",
      ocr_used: false,
      page_count: 8,
    },
  },
  tasks: {
    translation: {
      status: "done",
      progress: null,
      error: null,
      data: {
        target_langs: ["zh"],
        items: [
          {
            lang: "zh",
            sections: [
              {
                id: "sec-1",
                heading: "1. 程序（Program）与进程（Process）",
                content_md:
                  "**程序（Program）**是存储在磁盘上的被动实体（可执行文件），而**进程（Process）**是正在执行的活动实例，拥有独立的**进程控制块（Process Control Block）** [1]。",
              },
              {
                id: "sec-2",
                heading: "2. 周转时间公式",
                content_md:
                  "$n$ 个进程的平均周转时间为 $\\bar{T} = \\frac{1}{n}\\sum_{i=1}^{n}(C_i - A_i)$。\n\n```c\nint pid = fork();\n```",
              },
            ],
            glossary: [
              { src: "Program", tgt: "程序", lang: "zh" },
              { src: "Process", tgt: "进程", lang: "zh" },
              { src: "Process Control Block", tgt: "进程控制块", lang: "zh" },
            ],
          },
        ],
      },
    },
    summary: {
      status: "done",
      progress: null,
      error: null,
      data: {
        executive_summary:
          "本讲对比静态程序与动态进程的本质差异，介绍进程控制块（PCB）的作用及进程调度中平均周转时间的度量公式。",
        key_points: [
          "程序是磁盘上的静态可执行文件，进程是运行中的动态实例",
          "每个进程由唯一的进程控制块（PCB）维护寄存器与调度上下文",
          "周转时间等于完成时间减去到达时间（C_i - A_i）",
        ],
        section_summaries: [
          { id: "sec-1", heading: "1. Program vs Process", summary: "界定程序与进程边界及 PCB 职责。" },
          { id: "sec-2", heading: "2. Turnaround Time Formula", summary: "给出平均周转时间数学定义与 fork() 示例。" },
        ],
      },
    },
    analysis: {
      status: "done",
      progress: null,
      error: null,
      data: {
        helper_lang: "zh",
        structure: [
          { id: "sec-1", heading: "1. Program vs Process", level: 1, purpose: "建立核心概念区分" },
          { id: "sec-2", heading: "2. Turnaround Time Formula", level: 1, purpose: "引入定量调度评估指标" },
        ],
        key_terms: [
          {
            term: "Process Control Block",
            translation: "进程控制块",
            definition: "内核用于记录进程状态、程序计数器、CPU 寄存器与内存边界的数据结构。",
            context: "sec-1 进程实例的核心元数据",
          },
        ],
        difficult_points: [
          {
            point: "同一程序多次运行对应多个独立进程",
            reason: "易把共享只读代码段误认为共享栈与堆状态。",
            prerequisite: "CPU 寄存器与内存分段基础",
          },
        ],
        suggested_study_order: [
          "先精读 sec-1 区分 Program 与 Process",
          "再结合 sec-2 手算 3 个进程的周转时间",
        ],
        outline: {
          objectives: ["准确复述 Program 与 Process 的区别", "能够计算一组进程的平均周转时间"],
          sections: [
            { id: "sec-1", title: "1. Program vs Process", points: ["被动实体 vs 活动实例", "PCB 组成要素"] },
            { id: "sec-2", title: "2. Turnaround Time Formula", points: ["周转时间公式", "fork() 创建子进程"] },
          ],
        },
        quiz: [
          {
            question: "Which statement accurately distinguishes a process from a program?",
            options: [
              "A program is an active execution context; a process is a passive file on disk.",
              "A program is passive code on disk; a process is an active instance in execution with a PCB.",
              "They are strictly identical synonyms.",
              "A process cannot create child processes.",
            ],
            answer_index: 1,
            explanation: "程序是静态代码文件，进程是运行中的动态实例并由 PCB 追踪状态。",
            source_ref: "sec-1",
          },
          {
            question: "How is the turnaround time of process i calculated?",
            options: ["A_i - C_i", "C_i - A_i", "C_i + A_i", "C_i / A_i"],
            answer_index: 1,
            explanation: "周转时间定义为完成时间 C_i 减去到达时间 A_i。",
            source_ref: "sec-2",
          },
          {
            question: "Which structure stores a process's state and CPU registers?",
            options: ["Inode Table", "Process Control Block (PCB)", "Page Directory Only", "ARP Table"],
            answer_index: 1,
            explanation: "PCB 保存了进程的程序计数器、寄存器及调度状态信息。",
            source_ref: "sec-1",
          },
        ],
      },
    },
  },
};

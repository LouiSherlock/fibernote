import type { Metadata } from "next";
import { AboutPage } from "@/components/about/about-page";
import "./about.css";

export const metadata: Metadata = {
  title: "关于云笺 · Fibernote",
  description:
    "云笺 Fibernote 是一个会和你一起写的云端 Markdown 笔记空间：Markdown 写作、文件夹与标签、只读分享、导入导出，以及能读取实时草稿并调用 22 个笔记工具的 AI 助手。",
};

export default function AboutPageRoute() {
  return <AboutPage />;
}

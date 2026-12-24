import "katex/dist/katex.min.css";
import type { Metadata } from "next";
import { AboutPage } from "@/components/about/about-page";
import "./about.css";

export const metadata: Metadata = {
  title: "关于云笺 · Fibernote",
  description:
    "会和你一起写的云端 Markdown 笔记空间：写作、整理、只读分享，以及能直接操作笔记的小砚笔记助手。",
};

export default function AboutPageRoute() {
  return <AboutPage />;
}

import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { QuizLoading } from "@/components/quiz/QuizLoading";
import { SharedResult } from "@/components/quiz/SharedResult";
import { getQuizData } from "@/lib/quiz/data";

export const metadata: Metadata = { title: "성향 테스트 결과", robots: { index: false, follow: true } };

export default function QuizResultPage() {
  return (
    <Suspense fallback={<QuizLoading />}>
      <Result />
    </Suspense>
  );
}

async function Result() {
  await connection();
  return <SharedResult data={await getQuizData()} />;
}

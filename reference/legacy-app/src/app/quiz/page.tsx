import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/site";
import { connection } from "next/server";
import { Suspense } from "react";
import { QuizApp } from "@/components/quiz/QuizApp";
import { QuizLoading } from "@/components/quiz/QuizLoading";
import { getQuizData } from "@/lib/quiz/data";

export const metadata: Metadata = pageMetadata({
  title: "성향 테스트",
  path: "/quiz",
  description:
    "국회에서 의견이 갈린 법안 12개에 찬반을 고르고, 실제 국회의원·정당 표결과 내 선택을 비교해 볼 수 있어요.",
});

export default function QuizPage() {
  return (
    <Suspense fallback={<QuizLoading />}>
      <Quiz />
    </Suspense>
  );
}

async function Quiz() {
  await connection();
  return <QuizApp data={await getQuizData()} />;
}

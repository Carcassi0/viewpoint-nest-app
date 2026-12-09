import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/site";
import { Page, PageHeader, Section } from "@/components/page/Page";
import logoManifest from "../../../data/party/logos.json";
import styles from "./credits.module.scss";
import { Scroller } from "@/components/scroll/Scroller";

export const metadata: Metadata = pageMetadata({
  title: "자료 출처",
  path: "/credits",
  description:
    "ViewPoint가 쓰는 데이터·이미지·글꼴의 출처와 라이선스예요.",
});

type LogoEntry = {
  logo: string;
  file: string;
  source: string;
  license: string;
  licenseUrl: string | null;
  artist: string | null;
};

export default function CreditsPage() {
  const logos = Object.entries((logoManifest as { logos: Record<string, LogoEntry> }).logos);
  return (
    <Page>
      <PageHeader title="자료 출처" />
      <Section title="데이터">
        <ul className={styles.list}>
          <li>
            국회 본회의 표결, 의안, 의원 정보, 의원 사진, 의원 블로그·SNS 주소: <a href="https://open.assembly.go.kr">열린국회정보</a>{" "}
            (국회사무처, 출처표시)
          </li>
          <li>
            표결 당시 소속 정당: 위키백과 「대한민국 제20·21·22대 국회의원 목록」의 당적 변동 기록으로 다시 정리 (
            <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ko">CC BY-SA 4.0</a>)
          </li>
        </ul>
      </Section>
      <Section title="정당 로고">
        <Scroller axis="x">
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">정당</th>
                <th scope="col">로고</th>
                <th scope="col">라이선스</th>
                <th scope="col">작성자</th>
              </tr>
            </thead>
            <tbody>
              {logos.map(([key, l]) => (
                <tr key={key}>
                  <td>{key.replace(/\d{4}$/, "")}</td>
                  <td>
                    {/* eslint-disable-next-line @next/next/no-img-element -- 출처 표 안의 작은 원본 이미지 */}
                    <img src={l.logo} alt="" height={20} /> <a href={l.source}>{l.file}</a>
                  </td>
                  <td>{l.licenseUrl ? <a href={l.licenseUrl}>{l.license}</a> : l.license}</td>
                  <td>{l.artist ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroller>
      </Section>
      <Section title="디자인·글꼴">
        <ul className={styles.list}>
          <li>
            <a href="https://github.com/daangn/seed-design">SEED Design</a> (Apache-2.0)
          </li>
          <li>
            <a href="https://github.com/wanteddev/wanted-sans">Wanted Sans</a> (SIL OFL 1.1)
          </li>
        </ul>
      </Section>
    </Page>
  );
}

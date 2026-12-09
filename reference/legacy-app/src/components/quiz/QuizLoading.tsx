import { Bone, Loading } from "@/components/skeleton/Skeletons";
import styles from "./Quiz.module.scss";

/** 성향 테스트를 불러오는 동안: 전체 화면 위에 카드 모양 스켈레톤 */
export function QuizLoading() {
  return (
    <div className={styles.shell}>
      <div className={styles.stage}>
        <div className={styles.play}>
          <Loading>
            <div className={styles.deck}>
              <Bone w="100%" h="100%" r="16" />
            </div>
          </Loading>
        </div>
      </div>
    </div>
  );
}

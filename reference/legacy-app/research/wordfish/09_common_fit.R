# 공통 척도(모형 B) Wordshoal 추정, 21대 전체 위원회 (docs/wordfish-plan.md 10장)
#   cd research/wordfish && Rscript 09_common_fit.R [variant ...]
# 입력: data/speech/common/{variant}_dtm.parquet, _docs.parquet (08_common_docs.py)
# 출력: {variant}_theta.csv(의원), {variant}_debates.csv(회의별 적재값)
# 방향: 더불어민주당 의원 평균이 + 쪽(표결 지도와 같은 약속, 해석 아님)
suppressPackageStartupMessages({ library(quanteda); library(quanteda.textmodels); library(wordshoal); library(Matrix); library(arrow) })
set.seed(20261206)
D <- "../../data/speech/common"
args <- commandArgs(trailingOnly = TRUE)
variants <- if (length(args)) args else c("B_all", "B_full", "B_odd", "B_even", "B_21a", "B_21b")

for (v in variants) {
  t <- as.data.frame(read_parquet(file.path(D, paste0(v, "_dtm.parquet"))))
  d <- as.data.frame(read_parquet(file.path(D, paste0(v, "_docs.parquet"))))
  words <- sort(unique(t$word))
  m <- sparseMatrix(i = match(t$doc, d$doc), j = match(t$word, words), x = t$n,
                    dims = c(nrow(d), length(words)), dimnames = list(d$doc, words))
  x <- as.dfm(m)
  docvars(x) <- d
  fit <- textmodel_wordshoal(x, groups = d$meeting_id, authors = d$mona_cd)
  au <- data.frame(mona_cd = levels(as.factor(fit$authors)), theta = fit$theta, se = fit$se.theta)
  party <- tapply(d$party_key, d$mona_cd, function(p) names(sort(table(p), decreasing = TRUE))[1])
  ndeb <- tapply(d$meeting_id, d$mona_cd, length)
  au$party_key <- party[au$mona_cd]
  au$n_debates <- as.integer(ndeb[au$mona_cd])
  sg <- if (mean(au$theta[au$party_key == "더불어민주당"]) >= mean(au$theta[au$party_key != "더불어민주당"])) 1 else -1
  au$theta <- sg * au$theta
  write.csv(au, file.path(D, paste0(v, "_theta.csv")), row.names = FALSE)
  dg <- data.frame(meeting_id = levels(as.factor(fit$groups)), beta = sg * fit$beta, alpha = fit$alpha)
  write.csv(dg, file.path(D, paste0(v, "_debates.csv")), row.names = FALSE)
  cat(sprintf("\n%s: 의원 %d, 회의 %d\n", v, nrow(au), nrow(dg)))
}

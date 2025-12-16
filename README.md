# Neo4j Learning Guide

Neo4j 그래프 데이터베이스 학습 가이드 (Python 기반)

## 브랜치 구조

| 브랜치 | 내용 |
|--------|------|
| `guide` | 소스코드 (Jupyter notebooks, requirements.txt) |
| `guide-pages` | 빌드된 HTML (GitHub Pages용) |

## 빠른 시작

### 로컬 실행

```bash
# guide 브랜치 체크아웃
git checkout guide

# 의존성 설치
pip install -r requirements.txt

# Jupyter 실행
jupyter notebook notebooks/
```

### 온라인 가이드

GitHub Pages로 배포된 가이드 확인: `https://<username>.github.io/neo4j/`

## 학습 내용

1. **Beginner** - Neo4j 기본 개념, Cypher 쿼리 기초
2. **Intermediate** - 고급 쿼리 패턴, 인덱스, 제약조건
3. **Advanced** - 성능 최적화, 그래프 알고리즘

## 브랜치 설정 (처음 한 번만)

```bash
chmod +x setup-branches.sh
./setup-branches.sh
```

실행 후 GitHub Repository Settings → Pages에서:
- Source: `Deploy from a branch`
- Branch: `guide-pages` / `/ (root)`

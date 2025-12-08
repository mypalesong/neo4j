---
sidebar_position: 1
---

# 애플리케이션 개요

Neo4j를 활용한 7가지 실전 애플리케이션 기획서입니다.

## 애플리케이션 목록

| # | 애플리케이션 | 난이도 | 예상 개발 기간 | 핵심 기능 |
|---|-------------|--------|---------------|----------|
| 1 | [소셜 네트워크](./social-network) | 중급 | 8-12주 | 친구 추천, 피드, 인플루언서 |
| 2 | [추천 시스템](./recommendation-system) | 중급 | 6-10주 | 협업 필터링, 개인화 |
| 3 | [사기 탐지](./fraud-detection) | 고급 | 10-14주 | 패턴 탐지, 실시간 분석 |
| 4 | [지식 그래프](./knowledge-graph) | 중급 | 8-12주 | 시맨틱 검색, Q&A |
| 5 | [IT 인프라](./it-infrastructure) | 중급 | 6-8주 | 의존성 분석, 장애 관리 |
| 6 | [공급망 관리](./supply-chain) | 고급 | 10-14주 | 추적성, 리스크 분석 |
| 7 | [헬스케어](./healthcare) | 고급 | 12-16주 | 약물 상호작용, 진단 지원 |

## 산업별 분류

### 소비자 서비스 (B2C)
- 소셜 네트워크 플랫폼
- 추천 시스템

### 금융 서비스
- 사기 탐지 시스템

### 엔터프라이즈 (B2B)
- 지식 그래프
- IT 인프라 관리
- 공급망 관리

### 헬스케어
- 의료 정보 시스템

## 기술 복잡도 매트릭스

```
                    데이터 복잡도
                    Low    Medium    High
                   ┌──────┬──────┬──────┐
        Low        │      │  IT  │      │
                   │      │인프라│      │
기능    ───────────┼──────┼──────┼──────┤
복잡도  Medium     │      │ 지식 │ 추천 │
                   │      │그래프│시스템│
        ───────────┼──────┼──────┼──────┤
        High       │소셜  │ 공급 │ 사기 │
                   │네트워│  망  │ 탐지 │
                   └──────┴──────┴──────┘
```

## 공통 기술 스택

모든 애플리케이션에서 사용하는 공통 기술:

### Backend
```python
# Python 기반 권장 스택
neo4j==5.x          # Neo4j Python Driver
fastapi==0.100+     # Web Framework
pydantic==2.x       # Data Validation
redis==4.x          # Caching
celery==5.x         # Task Queue
```

### Frontend
```json
{
  "react": "^18.0.0",
  "typescript": "^5.0.0",
  "react-force-graph": "^1.x",
  "d3": "^7.x"
}
```

### Infrastructure
```yaml
services:
  neo4j:
    image: neo4j:5-enterprise
    ports:
      - "7474:7474"  # HTTP
      - "7687:7687"  # Bolt

  redis:
    image: redis:7-alpine

  api:
    build: ./backend
    depends_on:
      - neo4j
      - redis
```

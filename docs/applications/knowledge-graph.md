---
sidebar_position: 5
---

# 지식 그래프 시스템

Neo4j 기반 기업용 지식 그래프 기획서

## 1. 개요

### 1.1 프로젝트 목적
기업 내 분산된 지식(문서, 전문가, 프로젝트, 기술)을 그래프로 연결하여 지식 검색, 전문가 찾기, 학습 경로 추천 등을 제공하는 통합 지식 관리 플랫폼 구축.

### 1.2 비즈니스 목표
- 지식 검색 시간 70% 단축
- 전문가 찾기 효율 80% 향상
- 온보딩 시간 50% 단축
- 중복 업무 30% 감소

### 1.3 핵심 기능
1. **시맨틱 검색**: 의미 기반 지식 검색
2. **전문가 찾기**: 기술/도메인별 전문가 연결
3. **학습 경로**: 맞춤형 기술 학습 추천
4. **지식 맵**: 조직 지식 시각화

## 2. 기능 요구사항

### 2.1 핵심 기능

| 기능 | 설명 | 우선순위 |
|------|------|---------|
| 지식 검색 | 자연어 기반 검색 | P0 |
| 전문가 찾기 | 기술/프로젝트 기반 전문가 추천 | P0 |
| 문서 연결 | 관련 문서 자동 연결 | P0 |
| 지식 그래프 시각화 | 대화형 그래프 뷰 | P1 |
| 학습 경로 | 기술 습득 로드맵 | P1 |
| Q&A 시스템 | 질문-답변 매칭 | P2 |

### 2.2 사용자 시나리오

```
┌─────────────────────────────────────────────────────────────────┐
│                        사용자 시나리오                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. 신입 개발자 "김신입"                                          │
│     └─> "FastAPI 프로젝트 어떻게 시작하지?"                        │
│         └─> 관련 문서 + 튜토리얼 + 전문가 연결                     │
│                                                                  │
│  2. PM "이매니저"                                                 │
│     └─> "Neo4j 경험 있는 백엔드 개발자 누구?"                      │
│         └─> 전문가 목록 + 경력 + 프로젝트 이력                     │
│                                                                  │
│  3. 아키텍트 "박시니어"                                           │
│     └─> "마이크로서비스 패턴 관련 자료 전부"                       │
│         └─> 문서 + 발표자료 + 코드 + 관련 개념                     │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## 3. 데이터 모델

### 3.1 노드 정의

```cypher
// 직원
(:Employee {
  id: STRING,
  name: STRING,
  email: STRING,
  department: STRING,
  title: STRING,
  joinDate: DATE,
  bio: STRING
})

// 기술/스킬
(:Skill {
  id: STRING,
  name: STRING,
  category: STRING,     // 'Language', 'Framework', 'Tool', 'Domain'
  level: STRING,        // 'Beginner', 'Intermediate', 'Advanced'
  description: STRING
})

// 문서
(:Document {
  id: STRING,
  title: STRING,
  type: STRING,         // 'Guide', 'Tutorial', 'API Doc', 'RFC', 'Presentation'
  content: STRING,
  author: STRING,
  createdAt: DATETIME,
  updatedAt: DATETIME,
  views: INTEGER,
  likes: INTEGER
})

// 프로젝트
(:Project {
  id: STRING,
  name: STRING,
  description: STRING,
  status: STRING,       // 'Active', 'Completed', 'Archived'
  startDate: DATE,
  endDate: DATE
})

// 개념/토픽
(:Concept {
  id: STRING,
  name: STRING,
  definition: STRING,
  domain: STRING
})

// 질문
(:Question {
  id: STRING,
  title: STRING,
  content: STRING,
  status: STRING,       // 'Open', 'Answered', 'Closed'
  createdAt: DATETIME,
  views: INTEGER
})

// 답변
(:Answer {
  id: STRING,
  content: STRING,
  isAccepted: BOOLEAN,
  votes: INTEGER,
  createdAt: DATETIME
})
```

### 3.2 관계 정의

```cypher
// 직원-스킬 관계
(e:Employee)-[:HAS_SKILL {
  level: STRING,        // 'Beginner', 'Intermediate', 'Expert'
  years: INTEGER,
  endorsed: INTEGER     // 추천 수
}]->(s:Skill)

// 직원-프로젝트 관계
(e:Employee)-[:WORKED_ON {
  role: STRING,
  startDate: DATE,
  endDate: DATE
}]->(p:Project)

// 직원-문서 관계
(e:Employee)-[:AUTHORED]->(d:Document)
(e:Employee)-[:CONTRIBUTED_TO]->(d:Document)

// 프로젝트-기술 관계
(p:Project)-[:USES]->(s:Skill)

// 문서-기술 관계
(d:Document)-[:COVERS]->(s:Skill)
(d:Document)-[:COVERS]->(c:Concept)

// 기술 관계
(s1:Skill)-[:REQUIRES]->(s2:Skill)           // 선수 지식
(s1:Skill)-[:RELATED_TO]->(s2:Skill)         // 관련 기술
(s1:Skill)-[:ALTERNATIVE_TO]->(s2:Skill)     // 대체 기술

// 개념 관계
(c1:Concept)-[:PART_OF]->(c2:Concept)        // 상위 개념
(c1:Concept)-[:RELATED_TO]->(c2:Concept)

// Q&A 관계
(e:Employee)-[:ASKED]->(q:Question)
(e:Employee)-[:ANSWERED {answer_id: STRING}]->(q:Question)
(q:Question)-[:TAGGED_WITH]->(s:Skill)
(q:Question)-[:TAGGED_WITH]->(c:Concept)
```

### 3.3 데이터 모델 다이어그램

```
                              ┌───────────┐
                              │  Concept  │
                              └─────▲─────┘
                                    │ COVERS
                    ┌───────────────┼───────────────┐
                    │               │               │
             ┌──────┴──────┐ ┌──────┴──────┐ ┌──────┴──────┐
             │  Document   │ │   Skill     │ │  Question   │
             └──────▲──────┘ └──────▲──────┘ └──────▲──────┘
                    │               │               │
        AUTHORED    │    HAS_SKILL  │    ASKED      │
                    │               │               │
             ┌──────┴───────────────┴───────────────┴──────┐
             │                  Employee                   │
             └──────────────────────┬──────────────────────┘
                                    │ WORKED_ON
                                    ▼
                             ┌─────────────┐
                             │   Project   │
                             └─────────────┘
```

## 4. 핵심 Cypher 쿼리

### 4.1 시맨틱 검색

```cypher
// 키워드 기반 지식 검색 (문서 + 개념 + 전문가)
CALL {
  // 문서 검색
  MATCH (d:Document)
  WHERE d.title CONTAINS $keyword OR d.content CONTAINS $keyword
  RETURN d.id AS id, d.title AS title, 'Document' AS type, d.views AS score
  UNION
  // 개념 검색
  MATCH (c:Concept)
  WHERE c.name CONTAINS $keyword OR c.definition CONTAINS $keyword
  RETURN c.id AS id, c.name AS title, 'Concept' AS type, 100 AS score
  UNION
  // 기술로 문서 찾기
  MATCH (s:Skill)-[:COVERS]-(d:Document)
  WHERE s.name CONTAINS $keyword
  RETURN d.id AS id, d.title AS title, 'Document' AS type, d.views * 1.5 AS score
}
WITH id, title, type, score
ORDER BY score DESC
LIMIT 20
RETURN id, title, type, score
```

### 4.2 전문가 찾기

```cypher
// 특정 기술의 전문가 찾기
MATCH (e:Employee)-[r:HAS_SKILL]->(s:Skill)
WHERE s.name = $skillName
  AND r.level IN ['Intermediate', 'Expert']

// 프로젝트 경험 가중치
OPTIONAL MATCH (e)-[:WORKED_ON]->(p:Project)-[:USES]->(s)
WITH e, r, count(DISTINCT p) AS projectCount

// 문서 작성 가중치
OPTIONAL MATCH (e)-[:AUTHORED]->(d:Document)-[:COVERS]->(s)
WITH e, r, projectCount, count(DISTINCT d) AS docCount

// Q&A 활동 가중치
OPTIONAL MATCH (e)-[:ANSWERED]->(q:Question)-[:TAGGED_WITH]->(s)
WITH e, r, projectCount, docCount, count(DISTINCT q) AS answerCount

// 종합 점수 계산
WITH e, r,
     CASE r.level WHEN 'Expert' THEN 3 WHEN 'Intermediate' THEN 2 ELSE 1 END AS levelScore,
     projectCount * 2 AS projectScore,
     docCount * 1.5 AS docScore,
     answerCount * 1 AS answerScore

RETURN e {
  .id, .name, .department, .title, .email,
  skillLevel: r.level,
  yearsExperience: r.years,
  endorsements: r.endorsed,
  expertiseScore: levelScore + projectScore + docScore + answerScore
}
ORDER BY expertiseScore DESC
LIMIT 10
```

### 4.3 학습 경로 추천

```cypher
// 목표 기술까지의 학습 경로
MATCH (target:Skill {name: $targetSkill})

// 선수 지식 체인 찾기
MATCH path = (prereq:Skill)-[:REQUIRES*0..5]->(target)
WITH nodes(path) AS skillPath

// 각 기술별 학습 자료 매칭
UNWIND skillPath AS skill
OPTIONAL MATCH (d:Document)-[:COVERS]->(skill)
WHERE d.type IN ['Tutorial', 'Guide']

WITH skill, collect(d {.id, .title, .type})[0..3] AS resources
ORDER BY size(skillPath)

RETURN skill {
  .id, .name, .category, .level,
  resources: resources,
  estimatedHours: CASE skill.level
    WHEN 'Beginner' THEN 10
    WHEN 'Intermediate' THEN 20
    ELSE 40
  END
}
```

### 4.4 관련 지식 탐색

```cypher
// 특정 문서와 관련된 모든 지식 탐색
MATCH (d:Document {id: $documentId})

// 관련 기술
OPTIONAL MATCH (d)-[:COVERS]->(skill:Skill)
WITH d, collect(skill {.id, .name, .category}) AS skills

// 관련 개념
OPTIONAL MATCH (d)-[:COVERS]->(concept:Concept)
WITH d, skills, collect(concept {.id, .name}) AS concepts

// 관련 문서 (같은 기술/개념 다루는)
OPTIONAL MATCH (d)-[:COVERS]->(shared)<-[:COVERS]-(related:Document)
WHERE related <> d
WITH d, skills, concepts, collect(DISTINCT related {.id, .title, .type})[0..5] AS relatedDocs

// 저자 정보
OPTIONAL MATCH (author:Employee)-[:AUTHORED]->(d)

// 전문가 추천
OPTIONAL MATCH (expert:Employee)-[r:HAS_SKILL {level: 'Expert'}]->(s:Skill)<-[:COVERS]-(d)

RETURN d {
  .id, .title, .type, .content,
  author: author {.id, .name, .department},
  skills: skills,
  concepts: concepts,
  relatedDocuments: relatedDocs,
  experts: collect(DISTINCT expert {.id, .name, .department})[0..3]
}
```

### 4.5 조직 지식 통계

```cypher
// 기술별 조직 역량 분석
MATCH (s:Skill)<-[r:HAS_SKILL]-(e:Employee)
WITH s,
     count(e) AS totalExperts,
     count(CASE WHEN r.level = 'Expert' THEN 1 END) AS expertCount,
     count(CASE WHEN r.level = 'Intermediate' THEN 1 END) AS intermediateCount

// 프로젝트 사용 빈도
OPTIONAL MATCH (p:Project {status: 'Active'})-[:USES]->(s)
WITH s, totalExperts, expertCount, intermediateCount, count(p) AS activeProjects

// 문서 수
OPTIONAL MATCH (d:Document)-[:COVERS]->(s)
WITH s, totalExperts, expertCount, intermediateCount, activeProjects, count(d) AS documentCount

RETURN s.name AS skill,
       s.category AS category,
       totalExperts,
       expertCount,
       intermediateCount,
       activeProjects,
       documentCount,
       CASE
         WHEN expertCount >= 3 AND documentCount >= 5 THEN 'Strong'
         WHEN expertCount >= 1 AND documentCount >= 2 THEN 'Moderate'
         ELSE 'Weak'
       END AS organizationalCapability
ORDER BY totalExperts DESC
```

## 5. 시스템 아키텍처

### 5.1 전체 구성도

```
┌─────────────────────────────────────────────────────────────────┐
│                        Frontend                                  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │ Search UI   │  │ Graph View  │  │ Expert Dir  │             │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘             │
└─────────┼────────────────┼────────────────┼─────────────────────┘
          │                │                │
          └────────────────┼────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                      API Gateway                                 │
└─────────────────────────────┬───────────────────────────────────┘
                              │
          ┌───────────────────┼───────────────────┐
          ▼                   ▼                   ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│  Search Service │ │  Expert Service │ │ Learning Service│
│                 │ │                 │ │                 │
└────────┬────────┘ └────────┬────────┘ └────────┬────────┘
         │                   │                   │
         └───────────────────┼───────────────────┘
                             │
         ┌───────────────────┼───────────────────┐
         ▼                   ▼                   ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│     Neo4j       │ │  Elasticsearch  │ │   Vector DB     │
│  (Graph Data)   │ │  (Full-text)    │ │  (Embeddings)   │
└─────────────────┘ └─────────────────┘ └─────────────────┘
         ▲                   ▲                   ▲
         │                   │                   │
         └───────────────────┼───────────────────┘
                             │
┌─────────────────────────────────────────────────────────────────┐
│                    Data Ingestion Pipeline                       │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐        │
│  │Confluence│  │  GitHub  │  │   Jira   │  │   HR     │        │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘        │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 데이터 수집 파이프라인

```python
# 데이터 소스 연동
data_sources = {
    "confluence": {
        "type": "wiki",
        "sync": "hourly",
        "entities": ["Document", "Concept"]
    },
    "github": {
        "type": "code",
        "sync": "realtime",
        "entities": ["Project", "Skill"]
    },
    "jira": {
        "type": "project",
        "sync": "hourly",
        "entities": ["Project", "Employee"]
    },
    "hr_system": {
        "type": "hr",
        "sync": "daily",
        "entities": ["Employee", "Department"]
    },
    "slack": {
        "type": "communication",
        "sync": "realtime",
        "entities": ["Question", "Answer"]
    }
}
```

## 6. AI/ML 통합

### 6.1 자연어 처리

```python
# NLP 파이프라인
class KnowledgeNLP:
    def __init__(self):
        self.embedding_model = "sentence-transformers/all-MiniLM-L6-v2"
        self.ner_model = "custom-tech-ner"
        self.classifier = "document-classifier"

    def extract_entities(self, text):
        """문서에서 기술/개념 자동 추출"""
        entities = self.ner_model.predict(text)
        return {
            "skills": [e for e in entities if e.type == "SKILL"],
            "concepts": [e for e in entities if e.type == "CONCEPT"],
            "tools": [e for e in entities if e.type == "TOOL"]
        }

    def generate_embedding(self, text):
        """문서 임베딩 생성 (시맨틱 검색용)"""
        return self.embedding_model.encode(text)

    def classify_document(self, text):
        """문서 자동 분류"""
        return self.classifier.predict(text)
```

### 6.2 시맨틱 검색

```cypher
// 벡터 유사도 검색 (Neo4j + Vector Index)
CALL db.index.vector.queryNodes(
  'document_embeddings',
  10,
  $queryEmbedding
) YIELD node, score
WHERE score > 0.7
MATCH (node)-[:COVERS]->(s:Skill)
RETURN node {
  .id, .title, .type,
  skills: collect(s.name),
  similarityScore: score
}
ORDER BY score DESC
```

## 7. 구현 로드맵

### Phase 1: 기반 구축 (6주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 1-2 | 데이터 모델, 인프라 | Neo4j + ES 클러스터 |
| 3-4 | 데이터 수집 파이프라인 | Confluence/GitHub 연동 |
| 5-6 | 기본 검색 API | 키워드 검색 |

### Phase 2: 핵심 기능 (6주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 7-8 | 전문가 찾기 | Expert Directory |
| 9-10 | 지식 그래프 시각화 | Graph View |
| 11-12 | 학습 경로 | Learning Path |

### Phase 3: AI 통합 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 13-14 | NLP 파이프라인 | 자동 태깅 |
| 15-16 | 시맨틱 검색 | 의미 기반 검색 |

## 8. 측정 지표

### 8.1 사용성 지표

| 지표 | 현재 | 목표 |
|------|------|------|
| 검색 성공률 | 40% | 80% |
| 평균 검색 시간 | 5분 | 1분 |
| 전문가 연결 성공률 | 30% | 70% |
| 월간 활성 사용자 | - | 70% |

### 8.2 품질 지표

| 지표 | 목표 |
|------|------|
| 검색 정확도 (Precision@10) | > 0.8 |
| 검색 재현율 (Recall@10) | > 0.7 |
| 전문가 추천 만족도 | > 4.0/5.0 |
| 문서 최신성 | 90% (6개월 내) |

## 9. 예상 비용

### 9.1 인프라 (월간)

| 항목 | 비용 |
|------|------|
| Neo4j | $800 |
| Elasticsearch | $600 |
| Vector DB | $400 |
| Compute | $500 |
| **합계** | **~$2,300/월** |

### 9.2 ROI 분석

| 항목 | 연간 효과 |
|------|----------|
| 검색 시간 절감 | 200명 × 4시간/월 × $50 = $480K |
| 온보딩 단축 | 50명 × 2주 × $2K = $200K |
| 중복 업무 감소 | $150K |
| **총 절감** | **$830K** |

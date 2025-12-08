---
sidebar_position: 2
---

# 소셜 네트워크 플랫폼

Neo4j 기반 소셜 네트워크 플랫폼 기획서

## 1. 개요

### 1.1 프로젝트 목적
사용자 간의 관계를 중심으로 한 소셜 네트워크 플랫폼 구축. 친구 추천, 피드 생성, 커뮤니티 발견 등 관계 기반 기능에 Neo4j의 강점을 활용.

### 1.2 타겟 사용자
- 일반 소비자 (B2C)
- 예상 사용자 규모: 10만 ~ 100만 MAU

### 1.3 핵심 가치
- **연결**: 친구의 친구를 통한 네트워크 확장
- **발견**: 관심사 기반 사람/콘텐츠 발견
- **소통**: 실시간 피드 및 메시지

## 2. 기능 요구사항

### 2.1 핵심 기능 (MVP)

| 기능 | 설명 | 우선순위 |
|------|------|---------|
| 회원가입/로그인 | 소셜 로그인 지원 | P0 |
| 프로필 관리 | 기본 정보, 관심사 설정 | P0 |
| 친구 관계 | 친구 요청/수락/삭제 | P0 |
| 친구 추천 | FoF 기반 추천 | P0 |
| 뉴스피드 | 친구 활동 타임라인 | P0 |
| 게시물 CRUD | 텍스트/이미지 포스팅 | P0 |

### 2.2 확장 기능

| 기능 | 설명 | 우선순위 |
|------|------|---------|
| 그룹/커뮤니티 | 관심사 기반 그룹 | P1 |
| 인플루언서 탐색 | 영향력 있는 사용자 발견 | P1 |
| 실시간 알림 | 친구 활동 알림 | P1 |
| 6단계 분리 | 연결 경로 시각화 | P2 |
| 바이럴 분석 | 콘텐츠 확산 추적 | P2 |

## 3. 데이터 모델

### 3.1 노드 (Nodes)

```cypher
// User 노드
(:User {
  id: STRING,           // UUID
  username: STRING,     // 고유 사용자명
  email: STRING,        // 이메일
  name: STRING,         // 표시 이름
  bio: STRING,          // 자기소개
  profileImage: STRING, // 프로필 이미지 URL
  createdAt: DATETIME,
  lastActiveAt: DATETIME
})

// Post 노드
(:Post {
  id: STRING,
  content: STRING,
  imageUrl: STRING,
  createdAt: DATETIME,
  likeCount: INTEGER,
  commentCount: INTEGER
})

// Interest 노드
(:Interest {
  id: STRING,
  name: STRING,
  category: STRING
})

// Location 노드
(:Location {
  id: STRING,
  city: STRING,
  country: STRING,
  latitude: FLOAT,
  longitude: FLOAT
})
```

### 3.2 관계 (Relationships)

```cypher
// 친구 관계
(u1:User)-[:FRIENDS_WITH {since: DATETIME}]->(u2:User)

// 팔로우 관계 (단방향)
(u1:User)-[:FOLLOWS {since: DATETIME}]->(u2:User)

// 게시물 작성
(u:User)-[:POSTED {at: DATETIME}]->(p:Post)

// 좋아요
(u:User)-[:LIKED {at: DATETIME}]->(p:Post)

// 댓글
(u:User)-[:COMMENTED {content: STRING, at: DATETIME}]->(p:Post)

// 관심사
(u:User)-[:INTERESTED_IN]->(i:Interest)

// 위치
(u:User)-[:LIVES_IN]->(l:Location)
```

### 3.3 스키마 다이어그램

```
                    ┌──────────┐
                    │ Interest │
                    └────▲─────┘
                         │ INTERESTED_IN
                         │
┌──────────┐      ┌──────┴─────┐      ┌──────────┐
│ Location │◄─────│    User    │─────►│   Post   │
└──────────┘      └──────┬─────┘      └──────────┘
   LIVES_IN              │                 ▲
                         │ FRIENDS_WITH    │ LIKED
                         │ FOLLOWS         │ COMMENTED
                         ▼                 │
                  ┌────────────┐           │
                  │    User    │───────────┘
                  └────────────┘
```

## 4. 핵심 Cypher 쿼리

### 4.1 친구 추천 (Friend of Friend)

```cypher
// 친구의 친구 중 아직 친구가 아닌 사람 추천
MATCH (me:User {id: $userId})-[:FRIENDS_WITH]-(friend)-[:FRIENDS_WITH]-(fof:User)
WHERE NOT (me)-[:FRIENDS_WITH]-(fof) AND me <> fof
WITH fof, count(DISTINCT friend) AS mutualFriends
ORDER BY mutualFriends DESC
LIMIT 10
RETURN fof {
  .id, .username, .name, .profileImage,
  mutualFriends: mutualFriends
}
```

### 4.2 공통 관심사 기반 추천

```cypher
MATCH (me:User {id: $userId})-[:INTERESTED_IN]->(i:Interest)<-[:INTERESTED_IN]-(other:User)
WHERE me <> other AND NOT (me)-[:FRIENDS_WITH]-(other)
WITH other, collect(i.name) AS commonInterests
WHERE size(commonInterests) >= 2
RETURN other {
  .id, .username, .name, .profileImage,
  commonInterests: commonInterests,
  score: size(commonInterests)
}
ORDER BY score DESC
LIMIT 10
```

### 4.3 뉴스피드 생성

```cypher
// 친구들의 최근 게시물
MATCH (me:User {id: $userId})-[:FRIENDS_WITH]-(friend:User)-[:POSTED]->(post:Post)
WHERE post.createdAt > datetime() - duration('P7D')
OPTIONAL MATCH (me)-[liked:LIKED]->(post)
RETURN post {
  .id, .content, .imageUrl, .createdAt, .likeCount, .commentCount,
  author: friend {.id, .username, .name, .profileImage},
  isLiked: liked IS NOT NULL
}
ORDER BY post.createdAt DESC
LIMIT 20
```

### 4.4 인플루언서 탐색

```cypher
MATCH (u:User)
OPTIONAL MATCH (u)<-[f:FOLLOWS]-()
WITH u, count(f) AS followers
WHERE followers >= 1000
OPTIONAL MATCH (u)-[:POSTED]->(p:Post)
WHERE p.createdAt > datetime() - duration('P30D')
WITH u, followers, avg(p.likeCount) AS avgLikes
RETURN u {
  .id, .username, .name, .profileImage,
  followers: followers,
  engagement: avgLikes / followers * 100
}
ORDER BY followers DESC
LIMIT 20
```

### 4.5 연결 경로 찾기 (6단계 분리)

```cypher
MATCH (me:User {id: $userId}), (target:User {id: $targetId})
MATCH path = shortestPath((me)-[:FRIENDS_WITH*..6]-(target))
RETURN [n IN nodes(path) | n {.id, .username, .name, .profileImage}] AS connectionPath,
       length(path) AS degrees
```

## 5. 시스템 아키텍처

### 5.1 전체 구성도

```
┌─────────────────────────────────────────────────────────────┐
│                         Client                               │
│    ┌─────────────┐  ┌─────────────┐  ┌─────────────┐       │
│    │   Web App   │  │ Mobile iOS  │  │Mobile Android│       │
│    └──────┬──────┘  └──────┬──────┘  └──────┬──────┘       │
└───────────┼────────────────┼────────────────┼───────────────┘
            │                │                │
            ▼                ▼                ▼
┌─────────────────────────────────────────────────────────────┐
│                      API Gateway                             │
│                    (Kong / AWS ALB)                          │
└─────────────────────────────┬───────────────────────────────┘
                              │
            ┌─────────────────┼─────────────────┐
            ▼                 ▼                 ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────┐
│  User Service │   │  Feed Service │   │ Recommend Svc │
│   (FastAPI)   │   │   (FastAPI)   │   │   (FastAPI)   │
└───────┬───────┘   └───────┬───────┘   └───────┬───────┘
        │                   │                   │
        └─────────────────────────────────────────┘
                            │
                            ▼
        ┌───────────────────────────────────────┐
        │              Neo4j Cluster             │
        │  ┌─────────┐ ┌─────────┐ ┌─────────┐ │
        │  │ Leader  │ │Follower │ │Follower │ │
        │  └─────────┘ └─────────┘ └─────────┘ │
        └───────────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────┐
│     Redis     │   │  Elasticsearch │   │      S3      │
│    (Cache)    │   │   (Search)    │   │   (Images)   │
└───────────────┘   └───────────────┘   └───────────────┘
```

### 5.2 기술 스택

| 레이어 | 기술 | 용도 |
|--------|------|------|
| Frontend | React, TypeScript | Web Application |
| Mobile | React Native | iOS/Android |
| API Gateway | Kong | 라우팅, 인증, Rate Limiting |
| Backend | FastAPI (Python) | REST API |
| Graph DB | Neo4j Enterprise | 소셜 그래프 저장 |
| Cache | Redis Cluster | 세션, 피드 캐싱 |
| Search | Elasticsearch | 사용자/게시물 검색 |
| Storage | AWS S3 | 이미지 저장 |
| Queue | Redis Streams / Kafka | 비동기 작업 |

## 6. 성능 최적화

### 6.1 인덱스 전략

```cypher
// 필수 인덱스
CREATE INDEX user_id FOR (u:User) ON (u.id);
CREATE INDEX user_username FOR (u:User) ON (u.username);
CREATE INDEX user_email FOR (u:User) ON (u.email);
CREATE INDEX post_id FOR (p:Post) ON (p.id);
CREATE INDEX post_created FOR (p:Post) ON (p.createdAt);

// 복합 인덱스 (검색용)
CREATE INDEX user_name_search FOR (u:User) ON (u.name);

// 제약조건
CREATE CONSTRAINT user_id_unique FOR (u:User) REQUIRE u.id IS UNIQUE;
CREATE CONSTRAINT user_email_unique FOR (u:User) REQUIRE u.email IS UNIQUE;
```

### 6.2 캐싱 전략

```python
# Redis 캐싱 예시
CACHE_CONFIG = {
    "user_profile": {"ttl": 300, "key": "user:{user_id}"},
    "friend_list": {"ttl": 60, "key": "friends:{user_id}"},
    "feed": {"ttl": 30, "key": "feed:{user_id}:{page}"},
    "recommendations": {"ttl": 3600, "key": "reco:{user_id}"},
}
```

### 6.3 쿼리 최적화

```cypher
// Bad: 전체 탐색
MATCH (u:User)-[:FRIENDS_WITH*1..3]-(connected)
RETURN count(DISTINCT connected)

// Good: 제한된 탐색
MATCH (u:User {id: $userId})-[:FRIENDS_WITH*1..3]-(connected)
WITH DISTINCT connected
LIMIT 1000
RETURN count(connected)
```

## 7. 구현 로드맵

### Phase 1: MVP (8주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 1-2 | 프로젝트 설정, DB 스키마 | 개발 환경, 스키마 |
| 3-4 | 사용자 인증, 프로필 | 회원가입/로그인 API |
| 5-6 | 친구 관계, 추천 | 친구 API, 추천 알고리즘 |
| 7-8 | 피드, 게시물 | 피드 API, 기본 UI |

### Phase 2: 확장 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 9-10 | 그룹/커뮤니티 | 그룹 기능 |
| 11-12 | 실시간 알림, 검색 | 알림 시스템 |

### Phase 3: 고도화 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 13-14 | 성능 최적화 | 캐싱, 인덱스 튜닝 |
| 15-16 | 모니터링, 분석 | 대시보드 |

## 8. 예상 비용

### 8.1 인프라 비용 (월간, AWS 기준)

| 항목 | 스펙 | 비용 |
|------|------|------|
| Neo4j Cluster | 3x r5.xlarge | $1,200 |
| Redis | r6g.large | $200 |
| EC2 (API) | 3x t3.medium | $150 |
| S3 | 100GB | $5 |
| 기타 | - | $200 |
| **합계** | | **~$1,750/월** |

### 8.2 개발 인력

| 역할 | 인원 | 기간 |
|------|------|------|
| Backend 개발자 | 2명 | 16주 |
| Frontend 개발자 | 2명 | 16주 |
| DevOps | 1명 | 16주 |
| PM/디자이너 | 1명 | 16주 |

## 9. 리스크 및 대응

| 리스크 | 영향 | 대응 방안 |
|--------|------|----------|
| 스케일링 이슈 | High | Neo4j 클러스터링, 샤딩 전략 수립 |
| 피드 성능 저하 | Medium | 캐싱 강화, 비동기 처리 |
| 데이터 무결성 | High | 트랜잭션 관리, 백업 전략 |

---
sidebar_position: 3
---

# 추천 시스템

Neo4j 기반 E-Commerce 추천 시스템 기획서

## 1. 개요

### 1.1 프로젝트 목적
사용자 행동 데이터와 상품 관계를 그래프로 모델링하여 개인화된 상품 추천 제공. 협업 필터링과 콘텐츠 기반 필터링을 결합한 하이브리드 추천.

### 1.2 비즈니스 목표
- 전환율 20% 향상
- 평균 주문 금액 15% 증가
- 고객 재구매율 25% 향상

### 1.3 핵심 추천 유형
1. **"함께 구매한 상품"** - 연관 상품 추천
2. **"당신을 위한 추천"** - 개인화 추천
3. **"비슷한 고객이 구매한"** - 협업 필터링
4. **"이 상품을 본 후 구매한"** - 행동 기반 추천

## 2. 기능 요구사항

### 2.1 핵심 기능

| 기능 | 설명 | 추천 위치 |
|------|------|----------|
| 연관 상품 | 함께 구매되는 상품 | 상품 상세 페이지 |
| 개인화 추천 | 사용자별 맞춤 추천 | 메인 페이지 |
| 카테고리 추천 | 카테고리 내 인기 상품 | 카테고리 페이지 |
| 검색 추천 | 검색어 기반 추천 | 검색 결과 |
| 카트 추천 | 장바구니 보완 상품 | 장바구니 |

### 2.2 추천 알고리즘

```
┌─────────────────────────────────────────────────────────┐
│                    Hybrid Recommendation                 │
│  ┌──────────────────┐  ┌──────────────────────────────┐ │
│  │Collaborative     │  │Content-Based                 │ │
│  │Filtering         │  │Filtering                     │ │
│  │                  │  │                              │ │
│  │- User-User       │  │- Category similarity         │ │
│  │- Item-Item       │  │- Attribute matching          │ │
│  │- Matrix Factor   │  │- Brand affinity              │ │
│  └────────┬─────────┘  └──────────────┬───────────────┘ │
│           │                           │                  │
│           └───────────┬───────────────┘                  │
│                       ▼                                  │
│              ┌─────────────────┐                        │
│              │  Score Fusion   │                        │
│              │  & Re-ranking   │                        │
│              └────────┬────────┘                        │
│                       ▼                                  │
│              ┌─────────────────┐                        │
│              │ Final Rankings  │                        │
│              └─────────────────┘                        │
└─────────────────────────────────────────────────────────┘
```

## 3. 데이터 모델

### 3.1 노드 정의

```cypher
// 고객
(:Customer {
  id: STRING,
  email: STRING,
  segment: STRING,      // 'Premium', 'Standard', 'New'
  totalSpent: FLOAT,
  orderCount: INTEGER,
  createdAt: DATETIME
})

// 상품
(:Product {
  id: STRING,
  name: STRING,
  price: FLOAT,
  brand: STRING,
  rating: FLOAT,
  reviewCount: INTEGER,
  stock: INTEGER
})

// 카테고리
(:Category {
  id: STRING,
  name: STRING,
  level: INTEGER,       // 1=대분류, 2=중분류, 3=소분류
  path: STRING          // 'Electronics/Phones/Smartphones'
})

// 브랜드
(:Brand {
  id: STRING,
  name: STRING,
  tier: STRING          // 'Luxury', 'Premium', 'Standard'
})

// 주문
(:Order {
  id: STRING,
  totalAmount: FLOAT,
  status: STRING,
  createdAt: DATETIME
})
```

### 3.2 관계 정의

```cypher
// 구매 행동
(c:Customer)-[:PURCHASED {
  quantity: INTEGER,
  price: FLOAT,
  date: DATETIME
}]->(p:Product)

// 조회 행동
(c:Customer)-[:VIEWED {
  duration: INTEGER,    // 초
  date: DATETIME
}]->(p:Product)

// 장바구니 담기
(c:Customer)-[:ADDED_TO_CART {date: DATETIME}]->(p:Product)

// 위시리스트
(c:Customer)-[:WISHLISTED {date: DATETIME}]->(p:Product)

// 리뷰
(c:Customer)-[:REVIEWED {
  rating: INTEGER,
  content: STRING,
  date: DATETIME
}]->(p:Product)

// 상품-카테고리
(p:Product)-[:BELONGS_TO]->(cat:Category)

// 상품-브랜드
(p:Product)-[:MADE_BY]->(b:Brand)

// 카테고리 계층
(child:Category)-[:SUBCATEGORY_OF]->(parent:Category)

// 주문 관계
(c:Customer)-[:PLACED]->(o:Order)
(o:Order)-[:CONTAINS {quantity: INTEGER, price: FLOAT}]->(p:Product)
```

### 3.3 데이터 모델 다이어그램

```
                     ┌──────────┐
                     │  Brand   │
                     └────▲─────┘
                          │ MADE_BY
                          │
┌──────────┐       ┌──────┴─────┐       ┌──────────┐
│ Category │◄──────│  Product   │◄──────│  Order   │
└────▲─────┘       └──────▲─────┘       └────▲─────┘
     │ BELONGS_TO         │                  │ CONTAINS
     │                    │ PURCHASED        │
┌────┴─────┐              │ VIEWED           │ PLACED
│ Category │              │ WISHLISTED       │
└──────────┘       ┌──────┴─────┐            │
 SUBCATEGORY_OF    │  Customer  │────────────┘
                   └────────────┘
```

## 4. 핵심 Cypher 쿼리

### 4.1 협업 필터링 - "이 상품을 구매한 고객이 함께 구매한 상품"

```cypher
// Item-Item Collaborative Filtering
MATCH (p:Product {id: $productId})<-[:PURCHASED]-(c:Customer)-[:PURCHASED]->(other:Product)
WHERE other <> p
WITH other, count(DISTINCT c) AS coCustomers
// 같은 카테고리 우선
OPTIONAL MATCH (p)-[:BELONGS_TO]->(cat:Category)<-[:BELONGS_TO]-(other)
WITH other, coCustomers, CASE WHEN cat IS NOT NULL THEN 1.2 ELSE 1.0 END AS categoryBoost
RETURN other {
  .id, .name, .price, .rating, .brand,
  score: coCustomers * categoryBoost
}
ORDER BY score DESC
LIMIT 10
```

### 4.2 개인화 추천 - "당신을 위한 추천"

```cypher
// 사용자 행동 기반 개인화 추천
MATCH (me:Customer {id: $customerId})

// 내가 구매/조회한 상품의 카테고리
OPTIONAL MATCH (me)-[:PURCHASED|VIEWED]->(bought:Product)-[:BELONGS_TO]->(cat:Category)
WITH me, collect(DISTINCT cat) AS myCategories

// 비슷한 고객들
MATCH (me)-[:PURCHASED]->(common:Product)<-[:PURCHASED]-(similar:Customer)
WHERE similar <> me
WITH me, myCategories, similar, count(common) AS overlap
ORDER BY overlap DESC
LIMIT 20

// 비슷한 고객들이 구매했지만 내가 안 산 상품
MATCH (similar)-[:PURCHASED]->(rec:Product)
WHERE NOT (me)-[:PURCHASED]->(rec)

// 내 관심 카테고리 필터링
OPTIONAL MATCH (rec)-[:BELONGS_TO]->(recCat:Category)
WHERE recCat IN myCategories
WITH rec, count(DISTINCT similar) AS similarBuyers,
     CASE WHEN recCat IS NOT NULL THEN 1.5 ELSE 1.0 END AS catBoost

RETURN rec {
  .id, .name, .price, .rating, .brand,
  score: similarBuyers * catBoost
}
ORDER BY score DESC
LIMIT 20
```

### 4.3 장바구니 보완 추천

```cypher
// 장바구니에 있는 상품과 함께 구매되는 상품
MATCH (me:Customer {id: $customerId})-[:ADDED_TO_CART]->(cartItem:Product)
WITH collect(cartItem) AS cartItems

UNWIND cartItems AS item
MATCH (item)<-[:CONTAINS]-(o:Order)-[:CONTAINS]->(complement:Product)
WHERE NOT complement IN cartItems

// 함께 구매 빈도
WITH complement, count(DISTINCT o) AS coOrders

// 보완재 여부 (다른 카테고리면 가중치)
MATCH (complement)-[:BELONGS_TO]->(cat:Category)
WITH complement, coOrders, cat
RETURN complement {
  .id, .name, .price, .rating,
  category: cat.name,
  score: coOrders
}
ORDER BY score DESC
LIMIT 5
```

### 4.4 실시간 인기 상품

```cypher
// 최근 24시간 구매 기준 인기 상품
MATCH (p:Product)<-[r:PURCHASED]-()
WHERE r.date > datetime() - duration('PT24H')
WITH p, count(r) AS purchases
ORDER BY purchases DESC
LIMIT 20

MATCH (p)-[:BELONGS_TO]->(cat:Category)
RETURN p {
  .id, .name, .price, .rating,
  category: cat.name,
  purchases: purchases
}
```

### 4.5 브랜드 친화도 기반 추천

```cypher
// 고객의 브랜드 선호도 분석 후 추천
MATCH (me:Customer {id: $customerId})-[:PURCHASED]->(p:Product)-[:MADE_BY]->(b:Brand)
WITH me, b, count(p) AS brandPurchases
ORDER BY brandPurchases DESC
LIMIT 5

// 선호 브랜드의 미구매 상품
MATCH (b)<-[:MADE_BY]-(rec:Product)
WHERE NOT (me)-[:PURCHASED]->(rec)
AND rec.stock > 0

RETURN rec {
  .id, .name, .price, .rating,
  brand: b.name,
  score: brandPurchases * rec.rating
}
ORDER BY score DESC
LIMIT 10
```

## 5. 시스템 아키텍처

### 5.1 실시간 추천 파이프라인

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Web/App    │────►│  API Gateway │────►│ Recommend    │
│   Client     │     │              │     │ Service      │
└──────────────┘     └──────────────┘     └──────┬───────┘
                                                  │
                     ┌────────────────────────────┼────────────────────────────┐
                     │                            ▼                            │
                     │  ┌──────────────┐   ┌──────────────┐   ┌────────────┐ │
                     │  │    Redis     │   │    Neo4j     │   │  Feature   │ │
                     │  │   (Cache)    │   │   (Graph)    │   │   Store    │ │
                     │  └──────────────┘   └──────────────┘   └────────────┘ │
                     │         │                  │                  │        │
                     │         └──────────────────┼──────────────────┘        │
                     │                            │                            │
                     └────────────────────────────┼────────────────────────────┘
                                                  │
                     ┌────────────────────────────┼────────────────────────────┐
                     │         Batch Pipeline     │                            │
                     │                            ▼                            │
                     │  ┌──────────────┐   ┌──────────────┐   ┌────────────┐ │
                     │  │    Kafka     │──►│    Spark     │──►│  Model     │ │
                     │  │   (Events)   │   │  (Training)  │   │  Storage   │ │
                     │  └──────────────┘   └──────────────┘   └────────────┘ │
                     └─────────────────────────────────────────────────────────┘
```

### 5.2 추천 서비스 상세

```python
# 추천 서비스 구조
recommendation_service/
├── api/
│   ├── routes/
│   │   ├── product_reco.py    # 상품 추천 API
│   │   ├── personal_reco.py   # 개인화 추천 API
│   │   └── cart_reco.py       # 장바구니 추천 API
│   └── schemas/
│       └── recommendation.py
├── core/
│   ├── algorithms/
│   │   ├── collaborative.py   # 협업 필터링
│   │   ├── content_based.py   # 콘텐츠 기반
│   │   └── hybrid.py          # 하이브리드
│   ├── rankers/
│   │   └── reranker.py        # 점수 조정
│   └── filters/
│       └── business_rules.py  # 비즈니스 룰 필터
├── infrastructure/
│   ├── neo4j_client.py
│   ├── redis_cache.py
│   └── feature_store.py
└── config/
    └── settings.py
```

## 6. API 설계

### 6.1 추천 API 엔드포인트

```yaml
# Product Recommendations
GET /api/v1/products/{product_id}/recommendations
  - type: similar | complementary | substitute
  - limit: 10 (default)
  - Response: ProductRecommendation[]

# Personalized Recommendations
GET /api/v1/customers/{customer_id}/recommendations
  - context: home | category | search
  - category_id: optional
  - limit: 20 (default)
  - Response: PersonalRecommendation[]

# Cart Recommendations
GET /api/v1/cart/recommendations
  - customer_id: required
  - cart_items: product_id[]
  - limit: 5 (default)
  - Response: CartRecommendation[]

# Trending Products
GET /api/v1/products/trending
  - category_id: optional
  - timeframe: 24h | 7d | 30d
  - limit: 20 (default)
  - Response: TrendingProduct[]
```

### 6.2 응답 스키마

```json
{
  "recommendations": [
    {
      "product": {
        "id": "P001",
        "name": "상품명",
        "price": 29900,
        "image": "url",
        "rating": 4.5,
        "brand": "브랜드명"
      },
      "score": 0.95,
      "reason": "비슷한 고객 85%가 구매",
      "type": "collaborative"
    }
  ],
  "metadata": {
    "algorithm": "hybrid",
    "latency_ms": 45,
    "model_version": "v2.3.1"
  }
}
```

## 7. 성능 최적화

### 7.1 캐싱 전략

```python
CACHE_STRATEGIES = {
    # 상품 기반 추천: 상품별 캐싱
    "product_similar": {
        "key": "reco:product:{product_id}:similar",
        "ttl": 3600,  # 1시간
        "invalidate_on": ["product_update", "purchase_spike"]
    },

    # 개인화 추천: 사용자별 캐싱
    "personal_home": {
        "key": "reco:user:{user_id}:home",
        "ttl": 300,   # 5분
        "invalidate_on": ["purchase", "cart_update"]
    },

    # 인기 상품: 전역 캐싱
    "trending": {
        "key": "reco:trending:{category_id}:{timeframe}",
        "ttl": 900,   # 15분
        "invalidate_on": ["scheduled"]
    }
}
```

### 7.2 인덱스 최적화

```cypher
// 필수 인덱스
CREATE INDEX product_id FOR (p:Product) ON (p.id);
CREATE INDEX customer_id FOR (c:Customer) ON (c.id);
CREATE INDEX category_id FOR (cat:Category) ON (cat.id);

// 조회 성능 향상
CREATE INDEX product_rating FOR (p:Product) ON (p.rating);
CREATE INDEX product_stock FOR (p:Product) ON (p.stock);

// 관계 속성 인덱스 (Neo4j 5.x)
CREATE INDEX purchase_date FOR ()-[r:PURCHASED]-() ON (r.date);
```

### 7.3 쿼리 성능 벤치마크

| 쿼리 유형 | 평균 응답시간 | P99 응답시간 | 캐시 히트율 |
|----------|-------------|-------------|------------|
| 상품 유사 추천 | 25ms | 80ms | 85% |
| 개인화 추천 | 45ms | 150ms | 60% |
| 장바구니 추천 | 30ms | 100ms | 70% |
| 인기 상품 | 10ms | 30ms | 95% |

## 8. 구현 로드맵

### Phase 1: 기본 추천 (6주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 1-2 | 데이터 모델링, 환경 구축 | Neo4j 스키마, 개발 환경 |
| 3-4 | 연관 상품 추천 구현 | Item-Item CF API |
| 5-6 | 인기 상품, 카테고리 추천 | Trending API |

### Phase 2: 개인화 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 7-8 | 협업 필터링 고도화 | User-User CF |
| 9-10 | 하이브리드 모델 | 통합 추천 API |

### Phase 3: 최적화 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 11-12 | 캐싱, 성능 튜닝 | 응답시간 50ms 이하 |
| 13-14 | A/B 테스트 인프라 | 실험 플랫폼 |

## 9. 측정 지표 (KPI)

### 9.1 비즈니스 지표

| 지표 | 현재 | 목표 | 측정 방법 |
|------|------|------|----------|
| 추천 CTR | 2.5% | 5.0% | 추천 클릭 / 노출 |
| 추천 전환율 | 0.8% | 1.5% | 추천 구매 / 클릭 |
| AOV 기여 | - | +15% | 추천 상품 포함 주문 |
| 재구매율 | 25% | 35% | 30일 내 재구매 |

### 9.2 기술 지표

| 지표 | 목표 | 알림 임계값 |
|------|------|-----------|
| API 응답시간 (P95) | < 100ms | > 200ms |
| 캐시 히트율 | > 70% | < 50% |
| 추천 다양성 | > 0.7 | < 0.5 |
| 추천 커버리지 | > 80% | < 60% |

## 10. 리스크 관리

| 리스크 | 영향 | 대응 |
|--------|------|------|
| Cold Start | 신규 고객/상품 추천 불가 | 인기 기반 폴백, 콘텐츠 기반 |
| 필터 버블 | 추천 다양성 저하 | 탐색 비율 20% 유지 |
| 실시간 부하 | 피크 시간 지연 | 캐싱 강화, 오토스케일링 |
| 데이터 품질 | 추천 정확도 저하 | 이상치 탐지, 데이터 검증 |

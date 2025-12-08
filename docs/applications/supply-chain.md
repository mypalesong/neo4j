---
sidebar_position: 7
---

# 공급망 관리 시스템

Neo4j 기반 공급망 가시성 및 리스크 관리 시스템 기획서

## 1. 개요

### 1.1 프로젝트 목적
공급망 전체를 그래프로 모델링하여 제품 추적성, 공급업체 리스크 분석, 대체 공급 경로 탐색, 수요 예측을 지원하는 통합 공급망 관리 플랫폼 구축.

### 1.2 비즈니스 목표
- 공급망 가시성 100% 확보
- 공급 리스크 조기 감지 (30일 전)
- 재고 최적화 20% 비용 절감
- 리드타임 15% 단축

### 1.3 핵심 기능
1. **제품 추적성**: 원자재부터 완제품까지 전 과정 추적
2. **리스크 분석**: 공급업체/지역 리스크 평가
3. **대체 경로**: 공급 차질 시 대안 탐색
4. **BOM 분석**: 부품 구성표 영향 분석

## 2. 데이터 모델

### 2.1 노드 정의

```cypher
// 공급업체
(:Supplier {
  id: STRING,
  name: STRING,
  country: STRING,
  region: STRING,
  tier: INTEGER,        // 1=직접, 2=2차, 3=3차
  rating: FLOAT,        // 1-5
  certifications: LIST, // ['ISO9001', 'ISO14001']
  capacity: INTEGER,
  riskScore: FLOAT
})

// 부품/자재
(:Part {
  id: STRING,
  name: STRING,
  type: STRING,         // 'RawMaterial', 'Component', 'Assembly'
  unitCost: FLOAT,
  leadTime: INTEGER,    // 일
  moq: INTEGER,         // 최소 주문 수량
  safetyStock: INTEGER
})

// 제품
(:Product {
  id: STRING,
  sku: STRING,
  name: STRING,
  category: STRING,
  price: FLOAT,
  margin: FLOAT
})

// 창고
(:Warehouse {
  id: STRING,
  name: STRING,
  location: STRING,
  country: STRING,
  capacity: INTEGER,
  type: STRING          // 'Distribution', 'Manufacturing', 'FulFillment'
})

// 공장
(:Factory {
  id: STRING,
  name: STRING,
  country: STRING,
  capacity: INTEGER,
  type: STRING          // 'Assembly', 'Manufacturing'
})

// 운송 경로
(:ShippingRoute {
  id: STRING,
  mode: STRING,         // 'Sea', 'Air', 'Land', 'Rail'
  transitTime: INTEGER, // 일
  cost: FLOAT,
  carrier: STRING
})

// 주문
(:Order {
  id: STRING,
  type: STRING,         // 'Purchase', 'Sales'
  quantity: INTEGER,
  status: STRING,
  orderDate: DATE,
  dueDate: DATE
})

// 지역 리스크
(:RegionRisk {
  region: STRING,
  country: STRING,
  politicalRisk: FLOAT,
  naturalDisasterRisk: FLOAT,
  economicRisk: FLOAT,
  lastUpdated: DATE
})
```

### 2.2 관계 정의

```cypher
// 공급 관계
(s:Supplier)-[:SUPPLIES {
  price: FLOAT,
  leadTime: INTEGER,
  moq: INTEGER,
  contractEnd: DATE
}]->(p:Part)

// BOM (부품 구성표)
(parent:Part)-[:REQUIRES {
  quantity: INTEGER,
  unit: STRING
}]->(child:Part)

(product:Product)-[:MADE_FROM {quantity: INTEGER}]->(part:Part)

// 생산 관계
(f:Factory)-[:PRODUCES]->(product:Product)
(f:Factory)-[:LOCATED_IN]->(region:RegionRisk)

// 재고 관계
(p:Part)-[:STORED_IN {quantity: INTEGER, lastUpdated: DATETIME}]->(w:Warehouse)
(product:Product)-[:STORED_IN {quantity: INTEGER}]->(w:Warehouse)

// 물류 관계
(from:Warehouse)-[:SHIPS_TO {route: STRING}]->(to:Warehouse)
(s:Supplier)-[:DELIVERS_VIA]->(r:ShippingRoute)

// 주문 관계
(o:Order)-[:ORDERS]->(p:Part)
(o:Order)-[:PLACED_WITH]->(s:Supplier)
(o:Order)-[:DELIVERS_TO]->(w:Warehouse)
```

### 2.3 공급망 다이어그램

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Supply Chain Graph                           │
│                                                                      │
│   Tier 3           Tier 2           Tier 1          Manufacturer    │
│  ┌────────┐      ┌────────┐      ┌────────┐       ┌────────────┐   │
│  │Raw Mat │─────►│Component│─────►│Assembly│──────►│  Factory   │   │
│  │Supplier│      │Supplier │      │Supplier│       │            │   │
│  └────────┘      └────────┘      └────────┘       └─────┬──────┘   │
│       │              │               │                  │           │
│       └──────────────┴───────────────┴──────────────────┘           │
│                              │                                       │
│                              ▼                                       │
│                      ┌─────────────┐     ┌─────────────┐            │
│                      │ Warehouse   │────►│ Distribution│            │
│                      │ (Central)   │     │   Center    │            │
│                      └─────────────┘     └──────┬──────┘            │
│                                                 │                    │
│                                                 ▼                    │
│                                          ┌───────────┐              │
│                                          │  Customer │              │
│                                          └───────────┘              │
└─────────────────────────────────────────────────────────────────────┘
```

## 3. 핵심 Cypher 쿼리

### 3.1 제품 추적성 (Traceability)

```cypher
// 제품의 전체 공급 체인 추적
MATCH (product:Product {sku: $sku})
MATCH path = (product)-[:MADE_FROM|REQUIRES*]->(origin)
WHERE NOT (origin)-[:REQUIRES]->()

WITH path, nodes(path) AS components
UNWIND components AS component

OPTIONAL MATCH (s:Supplier)-[:SUPPLIES]->(component)
OPTIONAL MATCH (s)-[:LOCATED_IN]->(risk:RegionRisk)

WITH component, collect(DISTINCT s {
  .name, .country, .rating,
  regionRisk: risk.politicalRisk + risk.naturalDisasterRisk
}) AS suppliers

RETURN component {
  .id, .name, .type, .unitCost, .leadTime,
  suppliers: suppliers,
  supplierCount: size(suppliers),
  riskLevel: CASE
    WHEN size(suppliers) = 1 THEN 'HIGH'
    WHEN size(suppliers) = 2 THEN 'MEDIUM'
    ELSE 'LOW'
  END
}
ORDER BY component.type DESC
```

### 3.2 공급업체 리스크 분석

```cypher
// 공급업체별 리스크 스코어 계산
MATCH (s:Supplier)-[:SUPPLIES]->(part:Part)
OPTIONAL MATCH (s)-[:LOCATED_IN]->(risk:RegionRisk)

// 의존도 계산 (이 공급업체에 의존하는 제품 수)
OPTIONAL MATCH (product:Product)-[:MADE_FROM|REQUIRES*]->(part)
WITH s, risk, part, count(DISTINCT product) AS productDependency

// 대체 공급업체 수
OPTIONAL MATCH (alt:Supplier)-[:SUPPLIES]->(part)
WHERE alt <> s
WITH s, risk, part, productDependency,
     count(DISTINCT alt) AS alternativeCount

// 리스크 스코어 계산
WITH s, risk,
     sum(productDependency) AS totalDependency,
     avg(1.0 / (alternativeCount + 1)) AS concentrationRisk

RETURN s {
  .id, .name, .country, .rating,
  regionRisk: COALESCE(risk.politicalRisk, 0) +
              COALESCE(risk.naturalDisasterRisk, 0),
  totalDependency: totalDependency,
  concentrationRisk: concentrationRisk,
  overallRisk: (
    (1 - s.rating/5) * 0.3 +
    COALESCE(risk.politicalRisk, 0) * 0.2 +
    COALESCE(risk.naturalDisasterRisk, 0) * 0.2 +
    concentrationRisk * 0.3
  )
}
ORDER BY overallRisk DESC
```

### 3.3 대체 공급 경로 탐색

```cypher
// 특정 공급업체 차단 시 대체 경로
MATCH (blocked:Supplier {id: $supplierId})-[:SUPPLIES]->(part:Part)

// 같은 부품을 공급하는 대체 업체
MATCH (alt:Supplier)-[supply:SUPPLIES]->(part)
WHERE alt <> blocked
OPTIONAL MATCH (alt)-[:LOCATED_IN]->(risk:RegionRisk)

// 대체 업체 평가
WITH part, alt, supply, risk,
     alt.capacity AS capacity,
     alt.rating AS rating,
     supply.leadTime AS leadTime,
     supply.price AS price

RETURN part.name AS partName,
       alt {
         .id, .name, .country, .rating,
         leadTime: leadTime,
         price: price,
         capacity: capacity,
         regionRisk: COALESCE(risk.politicalRisk, 0),
         score: (
           rating * 0.3 +
           (1 - COALESCE(risk.politicalRisk, 0)) * 0.2 +
           (100 - leadTime) / 100 * 0.3 +
           capacity / 10000 * 0.2
         )
       } AS alternative
ORDER BY part.name, alternative.score DESC
```

### 3.4 BOM 영향 분석

```cypher
// 특정 부품 가격/리드타임 변경 시 영향
MATCH (changed:Part {id: $partId})

// 이 부품을 사용하는 모든 상위 부품/제품
MATCH (affected)-[:REQUIRES|MADE_FROM*]->(changed)
WHERE affected:Part OR affected:Product

// 사용량 계산
MATCH path = (affected)-[:REQUIRES|MADE_FROM*]->(changed)
WITH affected, changed,
     reduce(qty = 1, r IN relationships(path) | qty * r.quantity) AS totalQty

// 비용 영향 계산
WITH affected, changed, totalQty,
     totalQty * changed.unitCost AS componentCost

RETURN affected {
  .id, .name,
  type: labels(affected)[0],
  quantityUsed: totalQty,
  componentCostImpact: componentCost,
  percentageOfCost: CASE
    WHEN affected:Product THEN componentCost / affected.price * 100
    ELSE componentCost / affected.unitCost * 100
  END
}
ORDER BY componentCost DESC
```

### 3.5 재고 최적화 분석

```cypher
// 재고 부족 위험 분석
MATCH (p:Part)-[stock:STORED_IN]->(w:Warehouse)
OPTIONAL MATCH (s:Supplier)-[supply:SUPPLIES]->(p)

WITH p, w, stock,
     min(supply.leadTime) AS minLeadTime,
     p.safetyStock AS safetyStock

// 일일 소비량 계산 (최근 30일 주문 기준)
OPTIONAL MATCH (o:Order)-[:ORDERS]->(p)
WHERE o.orderDate > date() - duration('P30D')
WITH p, w, stock, minLeadTime, safetyStock,
     sum(o.quantity) / 30.0 AS dailyDemand

// 재고 일수 계산
WITH p, w, stock, minLeadTime, safetyStock, dailyDemand,
     CASE WHEN dailyDemand > 0
          THEN stock.quantity / dailyDemand
          ELSE 999 END AS daysOfStock

WHERE daysOfStock < minLeadTime + 7  // 리드타임 + 7일 버퍼

RETURN p.name AS part,
       w.name AS warehouse,
       stock.quantity AS currentStock,
       round(dailyDemand * 10) / 10 AS dailyDemand,
       round(daysOfStock) AS daysOfStock,
       minLeadTime AS supplierLeadTime,
       safetyStock,
       CASE
         WHEN daysOfStock < minLeadTime THEN 'CRITICAL'
         WHEN daysOfStock < minLeadTime + 3 THEN 'WARNING'
         ELSE 'WATCH'
       END AS riskLevel,
       ceil((safetyStock + minLeadTime * dailyDemand) - stock.quantity) AS reorderQty
ORDER BY daysOfStock
```

## 4. 시스템 아키텍처

### 4.1 전체 구성도

```
┌─────────────────────────────────────────────────────────────────┐
│                      External Data Sources                       │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  │   ERP    │ │   WMS    │ │   TMS    │ │ Supplier │           │
│  │ (SAP)    │ │          │ │          │ │  Portal  │           │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘           │
└───────┼────────────┼────────────┼────────────┼──────────────────┘
        │            │            │            │
        └────────────┴────────────┴────────────┘
                           │
                           ▼
              ┌───────────────────────────┐
              │   Data Integration Layer  │
              │    (Apache Kafka/NiFi)    │
              └───────────┬───────────────┘
                          │
          ┌───────────────┼───────────────┐
          ▼               ▼               ▼
┌─────────────────┐ ┌─────────────┐ ┌─────────────────┐
│  Supply Chain   │ │   Neo4j     │ │  Risk Engine    │
│  Analytics      │ │   (Graph)   │ │  (ML Models)    │
└────────┬────────┘ └──────┬──────┘ └────────┬────────┘
         │                 │                 │
         └─────────────────┼─────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                       API Gateway                                │
└─────────────────────────────┬───────────────────────────────────┘
                              │
          ┌───────────────────┼───────────────────┐
          ▼                   ▼                   ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│ Visibility      │ │ Risk Dashboard  │ │ Planning        │
│ Portal          │ │                 │ │ Console         │
└─────────────────┘ └─────────────────┘ └─────────────────┘
```

### 4.2 리스크 모니터링 모듈

```python
# 실시간 리스크 모니터링
risk_monitors = {
    "geopolitical": {
        "sources": ["reuters", "gdelt", "acled"],
        "update_frequency": "hourly",
        "alert_threshold": 0.7
    },
    "natural_disaster": {
        "sources": ["noaa", "usgs", "copernicus"],
        "update_frequency": "realtime",
        "alert_threshold": 0.8
    },
    "supplier_financial": {
        "sources": ["dun_bradstreet", "bloomberg"],
        "update_frequency": "daily",
        "alert_threshold": 0.6
    },
    "logistics": {
        "sources": ["freightos", "project44"],
        "update_frequency": "hourly",
        "alert_threshold": 0.5
    }
}
```

## 5. 대시보드 설계

### 5.1 주요 화면

```
┌─────────────────────────────────────────────────────────────────┐
│                    Supply Chain Dashboard                        │
├─────────────────────────────────────────────────────────────────┤
│ ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐    │
│ │ 전체 공급업체    │ │ 리스크 알림      │ │ 재고 현황       │    │
│ │     127         │ │     12 🔴       │ │  정상 85%      │    │
│ │   (3개국)       │ │    (Critical)   │ │  주의 15%      │    │
│ └─────────────────┘ └─────────────────┘ └─────────────────┘    │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              Global Supply Chain Map                      │   │
│  │                                                          │   │
│  │    [Interactive World Map with Supplier Locations]       │   │
│  │    - Color coded by risk level                          │   │
│  │    - Shipping routes visualization                      │   │
│  │                                                          │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                  │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────┐  ┌──────────────────────────────┐   │
│  │ Top Risk Suppliers   │  │ Inventory Alerts              │   │
│  │ 1. Supplier A 🔴 0.82│  │ Part X - 5 days left         │   │
│  │ 2. Supplier B 🟡 0.65│  │ Part Y - 8 days left         │   │
│  │ 3. Supplier C 🟡 0.58│  │ Part Z - 12 days left        │   │
│  └──────────────────────┘  └──────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

## 6. 구현 로드맵

### Phase 1: 기반 구축 (6주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 1-2 | 데이터 모델, ERP 연동 | Neo4j 스키마 |
| 3-4 | 공급업체/부품 데이터 | 마스터 데이터 |
| 5-6 | 기본 추적성 기능 | Traceability API |

### Phase 2: 리스크 관리 (6주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 7-8 | 리스크 스코어링 | Risk Engine |
| 9-10 | 대체 경로 분석 | Alternative API |
| 11-12 | 알림 시스템 | Alert System |

### Phase 3: 최적화 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 13-14 | 재고 최적화 | Inventory Planning |
| 15-16 | 대시보드, 리포팅 | Executive Dashboard |

## 7. 예상 비용 및 ROI

### 7.1 인프라 (월간)

| 항목 | 비용 |
|------|------|
| Neo4j Enterprise | $1,500 |
| Data Integration | $800 |
| Risk Data Feeds | $2,000 |
| Compute/Storage | $700 |
| **합계** | **~$5,000/월** |

### 7.2 ROI 분석

| 항목 | 연간 효과 |
|------|----------|
| 공급 중단 방지 | $500K |
| 재고 최적화 | $300K |
| 리드타임 단축 | $200K |
| 운영 효율화 | $150K |
| **총 효과** | **$1.15M** |

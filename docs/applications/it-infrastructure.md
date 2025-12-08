---
sidebar_position: 6
---

# IT 인프라 관리 시스템

Neo4j 기반 IT 인프라 의존성 관리 및 장애 분석 시스템 기획서

## 1. 개요

### 1.1 프로젝트 목적
IT 인프라 구성요소(서버, 서비스, 애플리케이션, 네트워크)의 의존성을 그래프로 모델링하여 장애 영향도 분석, 변경 관리, 용량 계획을 지원하는 CMDB(Configuration Management Database) 구축.

### 1.2 비즈니스 목표
- 장애 대응 시간 50% 단축 (MTTR 감소)
- 변경 실패율 40% 감소
- 인프라 가시성 100% 확보
- 다운타임 비용 30% 절감

### 1.3 핵심 기능
1. **의존성 맵핑**: 전체 인프라 관계 시각화
2. **영향도 분석**: 장애/변경 시 영향 범위 예측
3. **근본 원인 분석**: 장애 원인 신속 파악
4. **용량 계획**: 리소스 사용량 기반 예측

## 2. 기능 요구사항

### 2.1 핵심 기능

| 기능 | 설명 | 우선순위 |
|------|------|---------|
| 자동 디스커버리 | 인프라 자동 탐지 | P0 |
| 의존성 맵 | 실시간 토폴로지 시각화 | P0 |
| 영향도 분석 | 장애 영향 범위 계산 | P0 |
| 변경 영향 분석 | 변경 전 영향 예측 | P0 |
| 알림 통합 | 모니터링 도구 연동 | P1 |
| 용량 분석 | 리소스 추세 분석 | P1 |

### 2.2 사용자 시나리오

```
┌─────────────────────────────────────────────────────────────────┐
│                        사용자 시나리오                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. NOC 운영자 "DB 서버 장애 발생!"                               │
│     └─> "어떤 서비스가 영향받나요?"                               │
│         └─> 영향받는 애플리케이션/서비스 목록 + 담당자             │
│                                                                  │
│  2. DevOps "API 서버 패치 예정"                                   │
│     └─> "패치하면 뭐가 영향받죠?"                                 │
│         └─> 영향 범위 + 롤백 계획 + 승인 요청                     │
│                                                                  │
│  3. 아키텍트 "시스템 병목 지점은?"                                 │
│     └─> SPOF 분석 + 의존성 많은 컴포넌트                          │
│         └─> 개선 우선순위 리포트                                  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## 3. 데이터 모델

### 3.1 노드 정의

```cypher
// 서버/호스트
(:Server {
  id: STRING,
  hostname: STRING,
  ip: STRING,
  type: STRING,         // 'Physical', 'VM', 'Container'
  os: STRING,
  cpu: INTEGER,
  memory: INTEGER,      // GB
  status: STRING,       // 'Running', 'Stopped', 'Maintenance'
  environment: STRING,  // 'Production', 'Staging', 'Development'
  datacenter: STRING,
  rack: STRING
})

// 서비스
(:Service {
  id: STRING,
  name: STRING,
  type: STRING,         // 'Web', 'API', 'Database', 'Cache', 'Queue'
  version: STRING,
  port: INTEGER,
  protocol: STRING,
  status: STRING,
  healthEndpoint: STRING
})

// 애플리케이션
(:Application {
  id: STRING,
  name: STRING,
  tier: STRING,         // 'Frontend', 'Backend', 'Data'
  criticality: STRING,  // 'Critical', 'High', 'Medium', 'Low'
  owner: STRING,
  team: STRING,
  sla: FLOAT           // 99.9%
})

// 데이터베이스
(:Database {
  id: STRING,
  name: STRING,
  type: STRING,         // 'MySQL', 'PostgreSQL', 'MongoDB', 'Redis'
  role: STRING,         // 'Primary', 'Replica', 'Standalone'
  size: INTEGER,        // GB
  connections: INTEGER
})

// 로드밸런서
(:LoadBalancer {
  id: STRING,
  name: STRING,
  type: STRING,         // 'L4', 'L7'
  algorithm: STRING,    // 'RoundRobin', 'LeastConn', 'IPHash'
  vip: STRING
})

// 네트워크
(:Network {
  id: STRING,
  name: STRING,
  cidr: STRING,
  type: STRING,         // 'Public', 'Private', 'DMZ'
  vlan: INTEGER
})

// 팀
(:Team {
  id: STRING,
  name: STRING,
  oncallEmail: STRING,
  slackChannel: STRING
})
```

### 3.2 관계 정의

```cypher
// 호스팅 관계
(svc:Service)-[:RUNS_ON]->(srv:Server)
(app:Application)-[:DEPLOYED_ON]->(svc:Service)
(db:Database)-[:HOSTED_ON]->(srv:Server)

// 의존성 관계
(svc1:Service)-[:DEPENDS_ON {
  type: STRING,         // 'Hard', 'Soft'
  latencyMs: INTEGER,
  timeout: INTEGER
}]->(svc2:Service)

(app:Application)-[:USES]->(db:Database)
(app:Application)-[:CALLS]->(svc:Service)

// 네트워크 관계
(srv:Server)-[:CONNECTED_TO]->(net:Network)
(lb:LoadBalancer)-[:ROUTES_TO {weight: INTEGER}]->(srv:Server)
(svc:Service)-[:EXPOSED_VIA]->(lb:LoadBalancer)

// 복제 관계
(replica:Database)-[:REPLICATES_FROM {lag: INTEGER}]->(primary:Database)

// 소유 관계
(team:Team)-[:OWNS]->(app:Application)
(team:Team)-[:MANAGES]->(srv:Server)
```

### 3.3 인프라 토폴로지 다이어그램

```
                         ┌───────────────┐
                         │ LoadBalancer  │
                         └───────┬───────┘
                                 │ ROUTES_TO
                    ┌────────────┼────────────┐
                    ▼            ▼            ▼
              ┌──────────┐ ┌──────────┐ ┌──────────┐
              │ Server 1 │ │ Server 2 │ │ Server 3 │
              └────┬─────┘ └────┬─────┘ └────┬─────┘
                   │            │            │
                   │ RUNS_ON    │            │
                   ▼            ▼            ▼
              ┌──────────┐ ┌──────────┐ ┌──────────┐
              │ Service  │ │ Service  │ │ Service  │
              │  (API)   │ │  (Web)   │ │ (Worker) │
              └────┬─────┘ └────┬─────┘ └────┬─────┘
                   │            │            │
                   │ DEPENDS_ON │            │
                   └────────────┼────────────┘
                                ▼
                         ┌─────────────┐
                         │  Database   │
                         │  (Primary)  │
                         └──────┬──────┘
                                │ REPLICATES_FROM
                         ┌──────┴──────┐
                         │  Database   │
                         │  (Replica)  │
                         └─────────────┘
```

## 4. 핵심 Cypher 쿼리

### 4.1 장애 영향도 분석

```cypher
// 특정 서버 장애 시 영향받는 모든 컴포넌트
MATCH (failed:Server {hostname: $hostname})

// 직접 영향
OPTIONAL MATCH (svc:Service)-[:RUNS_ON]->(failed)
WITH failed, collect(svc) AS directServices

// 간접 영향 (서비스 의존성 체인)
UNWIND directServices AS svc
OPTIONAL MATCH (dependent)-[:DEPENDS_ON|CALLS*1..5]->(svc)
WITH failed, directServices, collect(DISTINCT dependent) AS indirectDependents

// 애플리케이션 영향
UNWIND directServices AS svc
OPTIONAL MATCH (app:Application)-[:DEPLOYED_ON|USES]->(svc)
WITH failed, directServices, indirectDependents, collect(DISTINCT app) AS affectedApps

// 팀/담당자
UNWIND affectedApps AS app
OPTIONAL MATCH (team:Team)-[:OWNS]->(app)

RETURN {
  failedComponent: failed {.hostname, .ip, .type},
  directImpact: {
    services: [s IN directServices | s {.name, .type, .status}]
  },
  indirectImpact: {
    components: size(indirectDependents),
    list: [d IN indirectDependents[0..10] | d {.name}]
  },
  businessImpact: {
    applications: [a IN affectedApps | a {.name, .criticality, .sla}],
    criticalCount: size([a IN affectedApps WHERE a.criticality = 'Critical'])
  },
  notifications: collect(DISTINCT team {.name, .oncallEmail, .slackChannel})
} AS impactAnalysis
```

### 4.2 변경 영향 사전 분석

```cypher
// 변경 대상과 영향 범위 분석
MATCH (target {id: $componentId})

// Upstream (이 컴포넌트에 의존하는 것들)
CALL {
  WITH target
  MATCH (upstream)-[:DEPENDS_ON|CALLS|USES*1..3]->(target)
  RETURN collect(DISTINCT upstream {
    .id, .name,
    type: labels(upstream)[0],
    distance: 1
  }) AS upstreamComponents
}

// Downstream (이 컴포넌트가 의존하는 것들)
CALL {
  WITH target
  MATCH (target)-[:DEPENDS_ON|CALLS|USES*1..3]->(downstream)
  RETURN collect(DISTINCT downstream {
    .id, .name,
    type: labels(downstream)[0]
  }) AS downstreamComponents
}

// 같은 서버의 다른 서비스
CALL {
  WITH target
  MATCH (target)-[:RUNS_ON|HOSTED_ON]->(host)<-[:RUNS_ON|HOSTED_ON]-(colocated)
  WHERE colocated <> target
  RETURN collect(DISTINCT colocated {.id, .name}) AS colocatedComponents
}

RETURN {
  target: target {.id, .name, type: labels(target)[0]},
  upstream: upstreamComponents,
  downstream: downstreamComponents,
  colocated: colocatedComponents,
  riskLevel: CASE
    WHEN size(upstreamComponents) > 10 THEN 'HIGH'
    WHEN size(upstreamComponents) > 5 THEN 'MEDIUM'
    ELSE 'LOW'
  END,
  recommendedWindow: CASE
    WHEN any(u IN upstreamComponents WHERE u.type = 'Application') THEN 'Off-Peak'
    ELSE 'Anytime'
  END
} AS changeAnalysis
```

### 4.3 SPOF (Single Point of Failure) 탐지

```cypher
// 단일 장애 지점 탐지
MATCH (component)
WHERE component:Server OR component:Service OR component:Database

// 의존하는 컴포넌트 수 계산
OPTIONAL MATCH (dependent)-[:DEPENDS_ON|CALLS|USES|RUNS_ON*1..2]->(component)
WITH component, count(DISTINCT dependent) AS dependentCount

// 중복성 확인
OPTIONAL MATCH (component)-[:REPLICATES_FROM|ROUTES_TO]-(redundant)
WITH component, dependentCount, count(redundant) AS redundancyCount

WHERE dependentCount >= 3 AND redundancyCount = 0

// 비즈니스 영향도
OPTIONAL MATCH (app:Application)-[:DEPLOYED_ON|USES*1..3]->(component)

RETURN component {
  .id, .name,
  type: labels(component)[0],
  dependentCount: dependentCount,
  redundancyCount: redundancyCount,
  affectedApplications: collect(DISTINCT app.name),
  criticalApps: size([a IN collect(app) WHERE a.criticality = 'Critical']),
  riskScore: dependentCount * (1 + size([a IN collect(app) WHERE a.criticality = 'Critical']) * 2)
}
ORDER BY riskScore DESC
LIMIT 20
```

### 4.4 서비스 의존성 체인

```cypher
// 특정 서비스의 전체 의존성 트리
MATCH (svc:Service {name: $serviceName})

// 의존성 경로 탐색
MATCH path = (svc)-[:DEPENDS_ON*1..5]->(dep)
WITH path, nodes(path) AS chain

UNWIND range(0, size(chain)-2) AS idx
WITH chain[idx] AS from, chain[idx+1] AS to,
     idx AS depth

RETURN from.name AS fromService,
       to.name AS toService,
       depth,
       to {
         .type, .status, .port,
         host: [(to)-[:RUNS_ON]->(s:Server) | s.hostname][0]
       } AS details
ORDER BY depth
```

### 4.5 네트워크 경로 분석

```cypher
// 두 서비스 간 네트워크 경로
MATCH (source:Service {name: $sourceService}),
      (target:Service {name: $targetService})

// 서비스 -> 서버 -> 네트워크 -> 서버 -> 서비스 경로
MATCH path = shortestPath(
  (source)-[:RUNS_ON|CONNECTED_TO|ROUTES_TO*]-(target)
)

WITH path, nodes(path) AS components, relationships(path) AS connections

RETURN {
  source: source.name,
  target: target.name,
  hops: length(path),
  path: [c IN components | {
    name: c.name,
    type: labels(c)[0],
    ip: c.ip
  }],
  networks: [c IN components WHERE c:Network | c.name],
  loadBalancers: [c IN components WHERE c:LoadBalancer | c.name]
}
```

## 5. 시스템 아키텍처

### 5.1 전체 구성도

```
┌─────────────────────────────────────────────────────────────────┐
│                     Data Collection Layer                        │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  │Prometheus│ │ AWS API  │ │ K8s API  │ │ServiceNow│           │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘           │
└───────┼────────────┼────────────┼────────────┼──────────────────┘
        │            │            │            │
        └────────────┼────────────┼────────────┘
                     ▼            ▼
              ┌─────────────────────────┐
              │    Discovery Agent      │
              │   (Auto-Discovery)      │
              └───────────┬─────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Processing Layer                            │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐       │
│  │ Graph Builder │  │ Dependency    │  │ Alert         │       │
│  │               │  │ Analyzer      │  │ Correlator    │       │
│  └───────┬───────┘  └───────┬───────┘  └───────┬───────┘       │
└──────────┼──────────────────┼──────────────────┼────────────────┘
           │                  │                  │
           └──────────────────┼──────────────────┘
                              ▼
                    ┌─────────────────┐
                    │     Neo4j       │
                    │   (CMDB)        │
                    └────────┬────────┘
                             │
           ┌─────────────────┼─────────────────┐
           ▼                 ▼                 ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────┐
│  Impact API   │   │ Topology API  │   │ Analysis API  │
└───────────────┘   └───────────────┘   └───────────────┘
           │                 │                 │
           └─────────────────┼─────────────────┘
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Presentation Layer                          │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐       │
│  │ Topology View │  │ Impact View   │  │ Dashboard     │       │
│  │ (Interactive) │  │ (Real-time)   │  │ (Metrics)     │       │
│  └───────────────┘  └───────────────┘  └───────────────┘       │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 자동 디스커버리 에이전트

```python
# Discovery Agent 구조
discovery_agent/
├── collectors/
│   ├── aws_collector.py       # AWS 리소스 수집
│   ├── k8s_collector.py       # Kubernetes 수집
│   ├── prometheus_collector.py # 메트릭 기반 수집
│   ├── network_scanner.py     # 네트워크 스캔
│   └── service_mesh.py        # Istio/Linkerd
├── parsers/
│   ├── topology_parser.py     # 토폴로지 파싱
│   └── dependency_parser.py   # 의존성 추론
├── sync/
│   ├── neo4j_sync.py          # Neo4j 동기화
│   └── diff_calculator.py     # 변경 감지
└── config/
    └── discovery_rules.yaml   # 디스커버리 규칙
```

## 6. 모니터링 통합

### 6.1 알림 상관관계 분석

```cypher
// 동시 발생 알림의 근본 원인 찾기
MATCH (alert:Alert)
WHERE alert.timestamp > datetime() - duration('PT5M')
  AND alert.status = 'FIRING'

// 알림 발생 컴포넌트
MATCH (alert)-[:FIRED_ON]->(component)

// 공통 의존성 찾기
MATCH (component)-[:DEPENDS_ON*1..3]->(root)
WITH root, collect(DISTINCT component) AS affectedComponents, collect(alert) AS alerts
WHERE size(affectedComponents) >= 2

// 근본 원인 후보
RETURN root {
  .id, .name,
  type: labels(root)[0],
  status: root.status,
  affectedCount: size(affectedComponents),
  affectedComponents: [c IN affectedComponents | c.name],
  relatedAlerts: size(alerts),
  probability: toFloat(size(affectedComponents)) /
               (1 + count { (root)<-[:DEPENDS_ON*1..3]-() })
}
ORDER BY probability DESC
LIMIT 5
```

### 6.2 Prometheus/Grafana 연동

```yaml
# 메트릭 기반 의존성 자동 감지
dependency_detection:
  prometheus_queries:
    # HTTP 요청 기반 의존성
    http_dependencies: |
      sum by (source_service, destination_service) (
        rate(http_requests_total[5m])
      ) > 0

    # TCP 연결 기반 의존성
    tcp_dependencies: |
      sum by (source_pod, destination_pod) (
        rate(tcp_connections_total[5m])
      ) > 0

  auto_update:
    interval: 5m
    confidence_threshold: 0.8
```

## 7. 구현 로드맵

### Phase 1: 기반 구축 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 1-2 | 데이터 모델, Neo4j 설정 | CMDB 스키마 |
| 3-4 | 수동 데이터 입력 UI | 관리 콘솔 |

### Phase 2: 자동화 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 5-6 | AWS/K8s 디스커버리 | 자동 수집 |
| 7-8 | 의존성 자동 감지 | 토폴로지 맵 |

### Phase 3: 분석 기능 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 9-10 | 영향도 분석 | Impact API |
| 11-12 | 알림 통합 | Alert Correlation |

## 8. 측정 지표

### 8.1 운영 지표

| 지표 | 현재 | 목표 |
|------|------|------|
| MTTR (평균 복구 시간) | 45분 | 20분 |
| 변경 성공률 | 85% | 95% |
| 영향도 분석 정확도 | - | 90% |
| CMDB 정확도 | - | 95% |

### 8.2 가용성 지표

| 지표 | 목표 |
|------|------|
| 시스템 가용성 | 99.9% |
| API 응답시간 (P95) | < 200ms |
| 데이터 동기화 지연 | < 5분 |

## 9. 예상 비용

### 9.1 인프라 (월간)

| 항목 | 비용 |
|------|------|
| Neo4j | $600 |
| Compute | $400 |
| Monitoring | $200 |
| **합계** | **~$1,200/월** |

### 9.2 ROI 분석

| 항목 | 연간 효과 |
|------|----------|
| 다운타임 감소 | $200K |
| 변경 실패 감소 | $100K |
| 운영 효율화 | $80K |
| **총 절감** | **$380K** |

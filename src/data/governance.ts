/** 实践名称、机制与关联技术来自个人治理经验。技术关联仅指本分类索引中的具体实现。 */
type StandardDiagram = { layout: 'split' | 'fallback' | 'retry'; labels: [string, string, string, string] };
type TraceDiagram = { layout: 'trace'; labels: [string, string, string, string, string, string, string, string] };

interface PracticeEmphasis {
  underline?: readonly string[];
  bold?: readonly string[];
}

interface Practice {
  key: string;
  title: string;
  design: string;
  mechanism: string;
  goal: string;
  emphasis: PracticeEmphasis;
  technologies: string[];
  diagram: StandardDiagram | TraceDiagram;
}

export const governanceGroups: { title: string; practices: Practice[] }[] = [
  {
    title: '接入与配置管理',
    practices: [
      {
        key: 'gateway', title: '网关路由',
        design: '把请求加解密、鉴权、跨域和路由收口在网关，业务服务只处理自己的请求。',
        mechanism: '在入口执行过滤规则，再按路径将请求转发到目标服务。',
        goal: '统一接入策略，减少业务侧的重复实现。',
        emphasis: {
          underline: ['收口在网关', '统一接入策略'],
          bold: ['只处理自己的请求', '过滤规则', '按路径'],
        },
        technologies: ['Spring Cloud Gateway', 'Zuul'],
        diagram: { layout: 'split', labels: ['请求', '网关', '服务 A', '服务 B'] },
      },
      {
        key: 'discovery', title: '全局配置广播',
        design: '把共用的开关、业务参数收拢到一起，一处修改、跨服务同步生效。',
        mechanism: '通过 Nacos 广播公共配置，不同服务简单声明就能收到通知。',
        goal: '打破单服务的配置隔离，一处变更就能让关联服务全部对齐。',
        emphasis: {
          underline: ['一处修改、跨服务同步生效', '关联服务全部对齐'],
          bold: ['Nacos', '简单声明'],
        },
        technologies: ['Nacos'],
        diagram: { layout: 'split', labels: ['配置变更', 'Nacos', '服务 A', '服务 B'] },
      },
    ],
  },
  {
    title: '流量调度与观测',
    practices: [
      {
        key: 'balancing', title: '负载均衡策略',
        design: '挑选实例时，同时考虑健康度、机房位置和可用容量。',
        mechanism: '用 Ribbon 筛选健康实例，同机房优先，再按权重分配流量。',
        goal: '减少跨机房调用，让不同容量的实例各尽其用。',
        emphasis: {
          underline: ['健康度、机房位置和可用容量', '减少跨机房调用'],
          bold: ['Ribbon', '同机房优先', '权重'],
        },
        technologies: ['Spring Cloud'],
        diagram: { layout: 'split', labels: ['调用方', 'Ribbon', '同机房', '异地备选'] },
      },
      {
        key: 'trace', title: '请求染色与链路追踪',
        design: '让一次请求穿过多个服务后，仍能还原路径、识别流量来源。',
        mechanism: '透传 Trace ID 和染色标记，用日志串联耗时，按标记识别灰度与压测流量。',
        goal: '定位慢调用，同时区分测试流量与真实业务。',
        emphasis: {
          underline: ['还原路径、识别流量来源', '定位慢调用'],
          bold: ['Trace ID', '染色标记', '灰度与压测流量'],
        },
        technologies: [],
        diagram: {
          layout: 'trace',
          labels: ['入口', '常规', '灰度', '服务 A', '服务 B', '灰度 A', '灰度 B', 'Trace ID + 染色标记透传'],
        },
      },
    ],
  },
  {
    title: '稳定性与故障隔离',
    practices: [
      {
        key: 'breaker', title: '信号量与降级熔断',
        design: '给下游调用留出明确的资源边界，故障发生时保住主链路。',
        mechanism: '用 Hystrix 或信号量限制并发。达到上限或熔断器打开时，快速降级。',
        goal: '避免慢调用占满资源，把影响控制在局部。',
        emphasis: {
          underline: ['保住主链路', '控制在局部'],
          bold: ['资源边界', 'Hystrix', '信号量', '快速降级'],
        },
        technologies: ['Spring Cloud'],
        diagram: { layout: 'fallback', labels: ['调用方', '熔断器', '下游服务', '降级返回'] },
      },
      {
        key: 'isolation', title: '异常隔离',
        design: '按业务边界和读写特征拆分资源，为高风险请求划出独立空间。',
        mechanism: '把服务与库表按边界拆分，让慢查询与核心业务使用不同的资源。',
        goal: '缩小故障的影响范围，让其他业务继续响应。',
        emphasis: {
          underline: ['划出独立空间', '缩小故障的影响范围'],
          bold: ['拆分资源', '慢查询', '核心业务'],
        },
        technologies: [],
        diagram: { layout: 'split', labels: ['请求', '业务边界', '核心服务', '隔离服务'] },
      },
    ],
  },
  {
    title: '工程底座与数据可靠性',
    practices: [
      {
        key: 'sdk', title: '技术底座 SDK',
        design: '把团队共同遵守的工程约定做成可直接引入的依赖。',
        mechanism: '以 Spring Boot Starter 封装日志、异常和公共组件，通过 SPI 提供扩展点。',
        goal: '统一服务行为，让团队少写胶水代码。',
        emphasis: {
          underline: ['可直接引入的依赖', '少写胶水代码'],
          bold: ['Spring Boot Starter', 'SPI'],
        },
        technologies: ['Spring Boot'],
        diagram: { layout: 'split', labels: ['工程约定', 'Starter', '服务 A', '服务 B'] },
      },
      {
        key: 'consistency', title: '异步消息与最终一致性',
        design: '在允许短暂数据差异的业务中，把写入与后续处理拆成两步。',
        mechanism: '按业务性质合理划分普通、顺序、事务消息，使用 RocketMQ 或 Kafka 削峰填谷。重试仍失败的消息转入死信队列，按需补偿。',
        goal: '缓冲流量峰值，让暂时失败的处理最终收敛。',
        emphasis: {
          underline: ['写入与后续处理拆成两步', '最终收敛'],
          bold: ['普通、顺序、事务消息', 'RocketMQ', 'Kafka', '死信队列'],
        },
        technologies: ['RocketMQ', 'Kafka'],
        diagram: { layout: 'retry', labels: ['生产者', '消息队列', '消费者', '失败补偿'] },
      },
    ],
  },
];

export const governancePractices = governanceGroups.flatMap(group => group.practices);

/** 实践名称、机制与关联技术来自个人治理经验。技术关联仅指本分类索引中的具体实现。 */
type StandardDiagram = {
  layout: 'split' | 'fallback' | 'retry';
  labels: [string, string, string, string];
  note?: string;
};
type PipelineDiagram = {
  layout: 'pipeline';
  labels: [string, string, string, string];
};
type TraceDiagram = {
  layout: 'trace';
  labels: [string, string, string, string, string, string, string, string];
};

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
  diagram: StandardDiagram | PipelineDiagram | TraceDiagram;
}

export const governanceGroups: { title: string; practices: Practice[] }[] = [
  {
    title: '上线稳定三板斧',
    practices: [
      {
        key: 'monitor', title: '可监控 · 指标可视化',
        design: '每次发布前后，关键指标都要能实时看见，让异常在影响扩大前先被自己发现。',
        mechanism: '在日志监控平台配置正则规则，实时采集变更链路的业务日志、错误码、异常行为和接口耗时（RT），并汇集到数据大盘做发布前后对比。',
        goal: '不再等用户反馈才发现问题，发布健不健康看大盘一眼就知道。',
        emphasis: {
          underline: ['实时看见', '看大盘一眼就知道'],
          bold: ['正则规则', '错误码', '接口耗时（RT）', '数据大盘'],
        },
        technologies: [],
        diagram: {
          layout: 'split',
          labels: ['变更链路', '正则抓取', '异常错误码', '指标与 RT'],
          note: '变更前后数据大盘实时对比',
        },
      },
      {
        key: 'canary', title: '可灰度 · 渐进式切流',
        design: '新版本不直接全量放开，先用小流量验证兼容性和稳定性，确认没问题再按比例逐步切流。',
        mechanism: '支持按用户 ID、租户、白名单、地域或请求头染色来分流，并把染色标记沿调用链透传，确保灰度流量始终落在灰度环境里。',
        goal: '把潜在问题的影响范围压到最小，平稳完成从验证到全量的过渡。',
        emphasis: {
          underline: ['先用小流量验证', '影响范围压到最小'],
          bold: ['按比例逐步切流', '用户 ID', '请求头染色'],
        },
        technologies: ['Spring Cloud Gateway', 'Spring Cloud'],
        diagram: {
          layout: 'trace',
          labels: ['入口', '常规', '灰度', '服务 A', '服务 B', '灰度 A', '灰度 B', '用户ID / 租户 / 白名单 / 染色头分流'],
        },
      },
      {
        key: 'rollback', title: '可回滚 · 快照与开关',
        design: '上线前就先把退路留好，代码和配置都能快速退回，且程序提前做好新老兼容与幂等处理。',
        mechanism: '保留上一版本的产物和配置快照，并在 Nacos 等配置中心预留动态开关；一旦线上异常，无需重新发版，一键就能切回老逻辑。',
        goal: '出问题时在分钟甚至秒级回到安全状态，把故障恢复成本降到最低。',
        emphasis: {
          underline: ['提前做好新老兼容与幂等处理', '分钟甚至秒级回到安全状态'],
          bold: ['产物和配置快照', 'Nacos', '动态开关'],
        },
        technologies: ['Nacos'],
        diagram: {
          layout: 'fallback',
          labels: ['流量入口', '动态开关', '新逻辑', '老逻辑快照'],
          note: '配置侧一键切回 · 兼容幂等',
        },
      },
    ],
  },
  {
    title: '高可用与故障隔离',
    practices: [
      {
        key: 'gateway', title: '网关统一接入收口',
        design: '把鉴权、加解密、跨域、限流这些公共安全逻辑统一收在网关层，让业务服务专心处理业务本身。',
        mechanism: '在 Spring Cloud Gateway 或 Zuul 入口编排统一的过滤器链，请求先通过验签和规则校验，再按路由规则转发给下游服务。',
        goal: '统一入口标准，省去各个业务服务反复实现同一套接入逻辑的麻烦。',
        emphasis: {
          underline: ['统一收在网关层', '专心处理业务本身'],
          bold: ['Spring Cloud Gateway', 'Zuul', '过滤器链'],
        },
        technologies: ['Spring Cloud Gateway', 'Zuul'],
        diagram: { layout: 'split', labels: ['外部请求', '企业网关', '业务服务 A', '业务服务 B'] },
      },
      {
        key: 'breaker', title: '并发护栏与降级熔断',
        design: '给下游调用设好并发和超时上限，依赖变慢或不可用时果断降级，优先保住核心主链路。',
        mechanism: '用信号量限制并发占用，配合熔断策略识别慢调用与持续报错；一旦触发阈值就快速失败，直接返回兜底结果。',
        goal: '防止一个慢接口拖垮整个线程池和连接池，把故障影响控制在局部。',
        emphasis: {
          underline: ['优先保住核心主链路', '把故障影响控制在局部'],
          bold: ['信号量', '熔断策略', '兜底结果'],
        },
        technologies: ['Spring Cloud'],
        diagram: { layout: 'fallback', labels: ['核心链路', '熔断护栏', '下游依赖', '降级兜底'] },
      },
      {
        key: 'isolation', title: '快慢链路与资源隔离',
        design: '不要让耗时的重查询、边缘任务和核心交易抢同一套资源，按业务重要程度和读写特征做隔离。',
        mechanism: '把耗时较长的非核心逻辑异步拆出去，核心业务与高风险慢查询使用独立的线程池、服务实例或库表，互不干扰。',
        goal: '大促高峰或边缘业务出抖动时，核心交易的响应依然稳得住。',
        emphasis: {
          underline: ['按业务重要程度和读写特征做隔离', '核心交易的响应依然稳得住'],
          bold: ['异步拆出去', '独立的线程池'],
        },
        technologies: [],
        diagram: { layout: 'split', labels: ['业务请求', '快慢分流', '核心主链路', '独立隔离池'] },
      },
    ],
  },
  {
    title: '数据一致与工程底座',
    practices: [
      {
        key: 'consistency', title: '异步削峰与最终一致',
        design: '在允许短暂异步延迟的场景里，把主写入和后续处理拆开执行，用异步解耦换取更高的吞吐和稳定性。',
        mechanism: '按业务特点选用普通、顺序或事务消息，借 RocketMQ 或 Kafka 缓冲流量峰值；消费端做好幂等，多次重试仍失败的消息转入死信队列按需补偿。',
        goal: '扛住突发流量洪峰，同时保证失败的处理最终能准确补齐、不丢不重。',
        emphasis: {
          underline: ['把主写入和后续处理拆开执行', '准确补齐、不丢不重'],
          bold: ['RocketMQ', 'Kafka', '幂等', '死信队列'],
        },
        technologies: ['RocketMQ', 'Kafka'],
        diagram: { layout: 'retry', labels: ['生产者', '消息队列', '幂等消费', '死信重试与补偿'] },
      },
      {
        key: 'trace', title: '全链路追踪与慢调用',
        design: '一次请求穿过多个服务后，依然能完整还原它的流转路径，慢在哪里、是不是压测流量一眼就能分清。',
        mechanism: '全链路透传 Trace ID 和流量标签，在网关、RPC 和消息节点串联每一步耗时，排查慢调用时直接定位到具体节点，同时隔离压测数据。',
        goal: '快速找到跨服务耗时瓶颈，让线上性能排查和全链路压测都有据可依。',
        emphasis: {
          underline: ['完整还原它的流转路径', '快速找到跨服务耗时瓶颈'],
          bold: ['Trace ID', '流量标签', '隔离压测数据'],
        },
        technologies: ['SOFAStack'],
        diagram: {
          layout: 'pipeline',
          labels: ['入口网关', '服务 A', '服务 B', 'Trace ID 透传 · 耗时串联定位慢调用'],
        },
      },
      {
        key: 'sdk', title: '工程底座 SDK 与规范',
        design: '团队协作光靠文档约定很难落地，把成熟的做法做成公共依赖，让「按规范写代码」变成默认体验。',
        mechanism: '用 Spring Boot Starter 封装统一的日志格式、异常处理、监控埋点和常用组件，同时留出 SPI 扩展点，方便不同业务按需定制。',
        goal: '让各服务的行为和排障习惯保持一致，减少重复的胶水代码。',
        emphasis: {
          underline: ['做成公共依赖', '减少重复的胶水代码'],
          bold: ['Spring Boot Starter', 'SPI'],
        },
        technologies: ['Spring Boot'],
        diagram: { layout: 'split', labels: ['工程基线', 'Starter', '服务 A', '服务 B'] },
      },
    ],
  },
];

export const governancePractices = governanceGroups.flatMap(group => group.practices);

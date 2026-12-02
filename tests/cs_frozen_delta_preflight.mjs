// B-002/B-008: tests-only dry run. No catalog output or source mutation.
// R-007 v0.16 manifest and exact fixture independently matched by V-089 (#7345862183).
// Fixed reviewed-fixture regression only: digests bind exact copied payloads, not live
// GitHub comment authenticity or future authorization. The CLI separately verifies
// raw frozen catalog Git blob bytes; preflight alone does not authenticate base data.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
// SHA-256 of JSON.stringify(record), derived from the eight original ledger records,
// not from the embedded fixture. Re-pin only after independent review of new inputs.
const reviewedPayloadDigests=Object.freeze({
  "7333512319": "b93149b16297bf7dd974de1059d845b1b9bc68aec64781fe70872848382f399e",
  "7334482668": "1905e10abc69b55aefd5a8a865e568dc649e381b61c052b9cacbb7b012d7cbd8",
  "7335447728": "894236197294757aad2c3e5ddf48136becfd41e5b0d1614d2c8c9e868c40171f",
  "7336517211": "84d02af43ed1ecae687e1310955a5dd372cb5cf184ccd499b6be4a7fecd4c0a7",
  "7337864425": "4ef20904d7a7ae4a3b7869e173fbd41b26d0db4cf87656cb223c4e9dee868625",
  "7338919542": "84d7aaacb165e169edc9ef1ac85cb12f23f4e7aee0c2ef9bc3a06db0da6068bb",
  "7340311588": "eb347e11aed7285e915c75dcd4dd310f76bf7da2576e5970e0d15c948c486976",
  "7343443792": "5824613d480542148b5491c3da91ac1beed2ae8a277bdde089353e738e5dc556"
});
function preflight(base, fixture) {
 const need=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),clone=x=>JSON.parse(JSON.stringify(x));
 const order=[[7333512319,7336187830,["node_patches"]],[7334482668,7336187830,["node_patches","resource_patches"]],[7335447728,7336187830,["node_patches","resource_patches"]],[7336517211,7337318548,["node_patches"]],[7337864425,7338528908,["node_patches"]],[7338919542,7341349280,["node_patches","conditional_followup_patches"]],[7340311588,7341349280,["node_patches"]],[7343443792,7344195280,["node_patches"]]];
 const baseline={main:"ba3bc376b7d1cfd47c69d1ee7fa66817ec702a26",head:"75979fccbb83eddef691ffa9e6a7f42cac931ce2",catalog:"fd1277a535cd7a21308759e47e60dba6fb726ea2"};
 need(fixture.handoff===7344816075&&same(fixture.baseline,baseline)&&base.status==="candidate"&&base.schema_version==="0.2.0","baseline");
 need(same(fixture.records.map(r=>[r.source,r.review,r.groups.map(g=>g.key)]),order),"source/review/order binding");
 const out=clone(base),changed=new Map(),applied=new Set(),overlap=[];let writes=0;
 for(const r of fixture.records){
  need(r.status==="candidate"&&r.schema_version===base.schema_version&&same(r.baseline,baseline),"record baseline "+r.source);
  for(const {key,patches} of r.groups){
   need(Array.isArray(patches)&&patches.length>0,"empty patch group");
   const isResource=key==="resource_patches", collection=isResource?"resources":"nodes",idField=isResource?"resource_id":"node_id",allowed=isResource?["recommendation"]:["next_notes","resource_refs"];
   const inGroup=new Set();
   for(const p of patches){
    const id=p[idField], target=out[collection].filter(n=>n.id===id);
    need(typeof id==="string"&&target.length===1&&!inGroup.has(id),"target missing/duplicate "+id);inGroup.add(id);
    need(key!=="conditional_followup_patches"||(id==="cs.os.paging"&&p.depends_on==="R-007 v0.12 #7337864425"&&applied.has(7337864425)),"conditional dependency");
    const keys=Object.keys(p.expected??{}).sort();
    need(keys.length>0&&same(keys,Object.keys(p.replacement??{}).sort())&&keys.every(k=>allowed.includes(k)),"field scope "+id);
    for(const k of keys){
     const row=target[0],value=p.replacement[k],field=collection+"/"+id+"/"+k;
     need(Object.hasOwn(row,k)&&same(row[k],p.expected[k])&&!same(row[k],value),"expected/no-op "+field);
     if(k==="next_notes")need(Array.isArray(value)&&value.length>0&&value.every(v=>typeof v==="string"&&v.trim()),"note type");
     if(k==="recommendation")need(typeof value==="string"&&value.trim(),"recommendation type");
     if(k==="resource_refs"){
      need(Array.isArray(value)&&value.every(v=>Object.keys(v).sort().join(",")==="resource_id,role"&&["primary","supplementary"].includes(v.role)&&out.resources.some(x=>x.id===v.resource_id)),"resource reference type");
      const ids=row[k].map(v=>v.resource_id);
      if(id==="cs.net.tcp"&&r.source===7334482668)ids.push("res.dordal.networks.2.0.11");
      need(same(value.map(v=>v.resource_id).sort(),ids.sort())&&new Set(value.map(v=>v.resource_id)).size===value.length&&value.filter(v=>v.role==="primary").length===1,"reference set/primary "+id);
     }
     if(changed.has(field))overlap.push([id,k]);else changed.set(field,{collection,id,k,original:clone(row[k])});
     row[k]=clone(value);writes++;
    }
   }
  }
  applied.add(r.source);
 }
 need(writes===40&&changed.size===38&&same(overlap,[["cs.os.paging","next_notes"],["cs.programming.bits","next_notes"]]),"write scope");
 const nodes=new Set([...changed.values()].filter(x=>x.collection==="nodes").map(x=>x.id)),resources=new Set([...changed.values()].filter(x=>x.collection==="resources").map(x=>x.id));
 need(nodes.size===30&&resources.size===2,"changed target counts");
 const counts=[out.nodes.length,out.resources.length,out.routes.length,out.nodes.reduce((s,n)=>s+n.practice.length,0),out.nodes.reduce((s,n)=>s+n.review.length,0)];
 need(same(counts,[35,20,5,62,61]),"catalog counts");
 need(out.resources.filter(x=>x.audio_grade==="A").length===0&&out.nodes.every(n=>!n.resource_refs.some(x=>x.resource_id==="res.stanford.cs144.2026fall"&&x.role==="primary")),"audio/primary scope");
 const reverted=clone(out);for(const {collection,id,k,original} of changed.values())reverted[collection].find(n=>n.id===id)[k]=original;
 need(same(reverted,base),"unrelated fields changed");
 const pattern=/(?<![A-Za-z0-9_:/@])https:\/\/[^\s，。；：！？、（）【】《》()<>"'\\]+/gu;
 let matching=0;const unmatched=[];
 for(const n of out.nodes){
  const approved=new Set([...n.practice,...n.review].flatMap(x=>x.sources));
  for(const note of n.next_notes)for(const match of note.matchAll(pattern)){
   if(approved.has(match[0]))matching++;else unmatched.push([n.id,match[0]]);
  }
 }
 const sorted=x=>x.map(v=>JSON.stringify(v)).sort();
 need(matching===41&&unmatched.length===13&&same(sorted(unmatched),sorted(fixture.unmatched)),"chapter link scope "+matching+"/"+unmatched.length);
 // Preserve structural regression coverage before exact reviewed-content binding.
 for(const r of fixture.records){
  need(createHash("sha256").update(JSON.stringify(r),"utf8").digest("hex")===reviewedPayloadDigests[r.source],"reviewed payload mismatch "+r.source);
 }
 return {writes,uniqueFields:changed.size,nodes:nodes.size,resources:resources.size,counts,matching,unmatched:unmatched.length};
}
function verify(base,fixture){
 const before=JSON.stringify([base,fixture]),result=preflight(base,fixture);
 const mutations=[
  f=>f.baseline.catalog="drift",
  f=>f.records.reverse(),
  f=>f.records.pop(),
  f=>f.records.push(f.records[0]),
  f=>f.records[0].review=0,
  f=>f.records[0].status="reviewed",
  f=>f.records[0].baseline.head="drift",
  f=>f.records[0].groups[0].patches[0].node_id="cs.missing",
  f=>f.records[0].groups[0].patches[0].expected.next_notes=["drift"],
  f=>{let p=f.records[0].groups[0].patches[0];p.expected.title="x";p.replacement.title="y"},
  f=>f.records[0].groups[0].patches[0].replacement.resource_refs[0].resource_id="res.missing",
  f=>f.records[5].groups[1].patches[0].depends_on="missing",
  f=>f.records[5].groups[1].patches[0].replacement.next_notes=[],
  f=>f.records[6].groups[0].patches[0].replacement.next_notes=f.records[6].groups[0].patches[0].expected.next_notes,
  f=>f.unmatched.pop(),
  f=>f.records[0].groups[0].patches[0].replacement.next_notes[0]="unreviewed incorrect prose",
  f=>f.records[0].groups[0].patches[0].unexpected=true
 ];
 let rejected=0;for(const change of mutations){const f=JSON.parse(JSON.stringify(fixture));change(f);try{preflight(base,f)}catch(error){if((rejected<15)===String(error.message).startsWith("reviewed payload mismatch"))throw Error("unexpected negative rejection path "+rejected+": "+error.message);rejected++;continue}throw Error("negative mutation accepted "+rejected)}
 if(JSON.stringify([base,fixture])!==before)throw Error("input mutation");
 return {...result,negativeRejected:rejected,inputUnchanged:true};
}
const fixture={
  "handoff": 7344816075,
  "baseline": {
    "main": "ba3bc376b7d1cfd47c69d1ee7fa66817ec702a26",
    "head": "75979fccbb83eddef691ffa9e6a7f42cac931ce2",
    "catalog": "fd1277a535cd7a21308759e47e60dba6fb726ea2"
  },
  "records": [
    {
      "source": 7333512319,
      "review": 7336187830,
      "task": "R-007 v0.8 / R-010 release support",
      "status": "candidate",
      "schema_version": "0.2.0",
      "baseline": {
        "main": "ba3bc376b7d1cfd47c69d1ee7fa66817ec702a26",
        "head": "75979fccbb83eddef691ffa9e6a7f42cac931ce2",
        "catalog": "fd1277a535cd7a21308759e47e60dba6fb726ea2"
      },
      "groups": [
        {
          "key": "node_patches",
          "patches": [
            {
              "node_id": "cs.net.layering",
              "expected": {
                "resource_refs": [
                  {
                    "resource_id": "res.stanford.cs144.2026fall",
                    "role": "primary"
                  },
                  {
                    "resource_id": "res.dordal.networks.2.0.11",
                    "role": "supplementary"
                  }
                ],
                "next_notes": [
                  "CS144 week2 Mon（目录定位）",
                  "画应用到链路的封装关系。",
                  "传输主线：可靠传输；网络主线：分组转发。"
                ]
              },
              "replacement": {
                "resource_refs": [
                  {
                    "resource_id": "res.dordal.networks.2.0.11",
                    "role": "primary"
                  },
                  {
                    "resource_id": "res.stanford.cs144.2026fall",
                    "role": "supplementary"
                  }
                ],
                "next_notes": [
                  "先读 Dordal §1.1、§1.3、§16.1：分层、首部与UDP端口。RFC768 Fields / User Interface 可核对数据报边界及空负载。",
                  "画应用到链路的封装关系。",
                  "传输主线：可靠传输；网络主线：分组转发。",
                  "CS144 Week 2 Mon 作为扩展阅读；课程目录可见，讲义正文访问尚未确认。"
                ]
              }
            },
            {
              "node_id": "cs.net.routing",
              "expected": {
                "resource_refs": [
                  {
                    "resource_id": "res.stanford.cs144.2026fall",
                    "role": "primary"
                  },
                  {
                    "resource_id": "res.dordal.networks.2.0.11",
                    "role": "supplementary"
                  }
                ],
                "next_notes": [
                  "CS144 week7（目录定位）；Dordal §13.5、§13.5.1"
                ]
              },
              "replacement": {
                "resource_refs": [
                  {
                    "resource_id": "res.dordal.networks.2.0.11",
                    "role": "primary"
                  },
                  {
                    "resource_id": "res.stanford.cs144.2026fall",
                    "role": "supplementary"
                  }
                ],
                "next_notes": [
                  "先读 Dordal 第13章开头及 §13.5.1：拓扑、SPF与下一跳。候选集合为空时停止，未到达的顶点不可达（参见 RFC2328 §16.1 步骤3）。",
                  "CS144 Week 7 的路由材料作为扩展阅读；不以 BGP 路径向量代替链路状态最短路径。"
                ]
              }
            }
          ]
        }
      ]
    },
    {
      "source": 7334482668,
      "review": 7336187830,
      "task": "R-007 v0.9 / R-010 release support",
      "status": "candidate",
      "schema_version": "0.2.0",
      "baseline": {
        "main": "ba3bc376b7d1cfd47c69d1ee7fa66817ec702a26",
        "head": "75979fccbb83eddef691ffa9e6a7f42cac931ce2",
        "catalog": "fd1277a535cd7a21308759e47e60dba6fb726ea2"
      },
      "groups": [
        {
          "key": "node_patches",
          "patches": [
            {
              "node_id": "cs.net.reliability",
              "expected": {
                "resource_refs": [
                  {
                    "resource_id": "res.stanford.cs144.2026fall",
                    "role": "primary"
                  },
                  {
                    "resource_id": "res.dordal.networks.2.0.11",
                    "role": "supplementary"
                  },
                  {
                    "resource_id": "res.ietf.rfc9293",
                    "role": "supplementary"
                  }
                ],
                "next_notes": [
                  "CS144 week2 Wed（目录定位）",
                  "模拟一次丢包后超时重传。",
                  "将可靠传输机制迁移到 TCP 字节流。"
                ]
              },
              "replacement": {
                "resource_refs": [
                  {
                    "resource_id": "res.dordal.networks.2.0.11",
                    "role": "primary"
                  },
                  {
                    "resource_id": "res.stanford.cs144.2026fall",
                    "role": "supplementary"
                  },
                  {
                    "resource_id": "res.ietf.rfc9293",
                    "role": "supplementary"
                  }
                ],
                "next_notes": [
                  "先读 Dordal §8.1、§8.1.1：https://intronetworks.cs.luc.edu/current2/ComputerNetworks/slidingwindows.html；区分数据丢失、ACK丢失、延迟超时。停等模型的 ACK 编号表示收到该包，不等同于 TCP 的下一期望字节编号。",
                  "模拟一次丢包后超时重传；重复包不重复交付。",
                  "将可靠传输机制迁移到 TCP 字节流。CS144 Week 2 Wed 与字节重组实验保留为扩展阅读。"
                ]
              }
            },
            {
              "node_id": "cs.net.tcp",
              "expected": {
                "resource_refs": [
                  {
                    "resource_id": "res.stanford.cs144.2026fall",
                    "role": "primary"
                  },
                  {
                    "resource_id": "res.ietf.rfc9293",
                    "role": "supplementary"
                  }
                ],
                "next_notes": [
                  "CS144 week3–4（目录定位）",
                  "画丢失字节段后的累计确认。",
                  "继续区分接收方流量限制与网络拥塞限制。",
                  "先做累计ACK，再阅读RFC 9293 §§2.2、3.4、3.6.1及Python socket HOWTO，完成长度前缀与半关闭实验；随后理解HTTP消息分帧及连接复用。实验建议具备基础编程。"
                ]
              },
              "replacement": {
                "resource_refs": [
                  {
                    "resource_id": "res.ietf.rfc9293",
                    "role": "primary"
                  },
                  {
                    "resource_id": "res.stanford.cs144.2026fall",
                    "role": "supplementary"
                  },
                  {
                    "resource_id": "res.dordal.networks.2.0.11",
                    "role": "supplementary"
                  }
                ],
                "next_notes": [
                  "先读 RFC 9293 §§2.2、3.4（有序字节流与累计ACK），再画缺口填补后的累计ACK；本练习不处理序号回绕、冲突重叠或SACK。Dordal第17章开头可辅助理解字节流。",
                  "继续区分接收方流量限制与网络拥塞限制。",
                  "再读 RFC 9293 §§3.6.1、3.7 以及 Python socket HOWTO 的 Using a Socket / Disconnecting；参考 socket.recv 与 shutdown API，完成长度前缀与半关闭实验。仅采用对应分帧/半关闭段落，不采用HOWTO的HTTP单次连接概括。随后学习HTTP消息分帧及连接复用。实验建议具备基础编程。",
                  "CS144 Week 3–4 及 TCP Receiver 实验保留为扩展阅读；不要求校内环境。"
                ]
              }
            }
          ]
        },
        {
          "key": "resource_patches",
          "patches": [
            {
              "resource_id": "res.dordal.networks.2.0.11",
              "expected": {
                "recommendation": "用于以太网与交换机教学主线；保留整书唯一 ID，按章节定位而非重复建资源。"
              },
              "replacement": {
                "recommendation": "按节点章节导读阅读：以太网帧与交换机、网络分层与封装、停等与滑动窗口、IPv4转发、路由计算，以及TCP字节流概念。协议精确语义按相应RFC核对。整书保留唯一资源ID，不要求通读。"
              }
            }
          ]
        }
      ]
    },
    {
      "source": 7335447728,
      "review": 7336187830,
      "task": "R-007 v0.9.1 / v0.10 — R-010",
      "status": "candidate",
      "schema_version": "0.2.0",
      "baseline": {
        "main": "ba3bc376b7d1cfd47c69d1ee7fa66817ec702a26",
        "head": "75979fccbb83eddef691ffa9e6a7f42cac931ce2",
        "catalog": "fd1277a535cd7a21308759e47e60dba6fb726ea2"
      },
      "groups": [
        {
          "key": "node_patches",
          "patches": [
            {
              "node_id": "cs.net.congestion",
              "expected": {
                "resource_refs": [
                  {
                    "resource_id": "res.stanford.cs144.2026fall",
                    "role": "primary"
                  },
                  {
                    "resource_id": "res.ietf.rfc5681",
                    "role": "supplementary"
                  }
                ],
                "next_notes": [
                  "CS144 week5（目录定位）",
                  "区分瓶颈队列积累与接收端流控。",
                  "先做普通新数据窗口预算，再阅读RFC5681 §2、§3.1，比较慢启动与拥塞避免，并观察首次超时后的窗口上界；快速恢复和现代拥塞控制算法另学。"
                ]
              },
              "replacement": {
                "resource_refs": [
                  {
                    "resource_id": "res.ietf.rfc5681",
                    "role": "primary"
                  },
                  {
                    "resource_id": "res.stanford.cs144.2026fall",
                    "role": "supplementary"
                  }
                ],
                "next_notes": [
                  "先读 RFC5681 §2、§3.1：https://www.rfc-editor.org/rfc/rfc5681.html；区分瓶颈队列与接收端流控，理解实际在途数据和窗口上限。",
                  "先做普通新数据窗口预算，再做慢启动、拥塞避免及首次RTO实验；在阈值相等时本题选择拥塞避免。区分普通新数据与重传。",
                  "经典RFC5681教学模型，不代表现代TCP的默认初始窗口或全部拥塞算法；快速恢复及CUBIC/BBR另学。CS144 Week 5 保留为辅助阅读。"
                ]
              }
            },
            {
              "node_id": "cs.net.forwarding",
              "expected": {
                "resource_refs": [
                  {
                    "resource_id": "res.stanford.cs144.2026fall",
                    "role": "primary"
                  },
                  {
                    "resource_id": "res.dordal.networks.2.0.11",
                    "role": "supplementary"
                  },
                  {
                    "resource_id": "res.ietf.rfc4632",
                    "role": "supplementary"
                  },
                  {
                    "resource_id": "res.ietf.rfc1812",
                    "role": "supplementary"
                  },
                  {
                    "resource_id": "res.ietf.rfc8201",
                    "role": "supplementary"
                  }
                ],
                "next_notes": [
                  "CS144 week4 Wed（目录定位）",
                  "给定前缀表选择最长匹配。",
                  "先掌握IPv4前缀与子网边界，再练最长前缀匹配及TTL，最后阅读RFC1812差错反馈小节；基础二进制与位运算为建议学习准备。",
                  "子网计算请读RFC 4632 §3.1及Python ipaddress；Dordal 2.0.11 §9.6的147.126.16.0/20示例第三字节范围应为16–31，不是32–63。",
                  "先学习IP分组转发与ICMP反馈，再对比RFC791 §2.3、RFC1191 §4、RFC8200 §§4.5、5及RFC8201 §§3、4，完成MTU练习。随后理解传输层分包与MSS。"
                ]
              },
              "replacement": {
                "resource_refs": [
                  {
                    "resource_id": "res.dordal.networks.2.0.11",
                    "role": "primary"
                  },
                  {
                    "resource_id": "res.stanford.cs144.2026fall",
                    "role": "supplementary"
                  },
                  {
                    "resource_id": "res.ietf.rfc4632",
                    "role": "supplementary"
                  },
                  {
                    "resource_id": "res.ietf.rfc1812",
                    "role": "supplementary"
                  },
                  {
                    "resource_id": "res.ietf.rfc8201",
                    "role": "supplementary"
                  }
                ],
                "next_notes": [
                  "先读 Dordal §9.5、§9.5.1：https://intronetworks.cs.luc.edu/current2/ComputerNetworks/ipv4.html；区分前缀匹配、下一跳及默认路由。用RFC4632 §3.1、§5.1和Python ipaddress核对子网、精确聚合与最长匹配。基础二进制与位运算为建议学习准备。",
                  "Dordal 2.0.11 §9.6 的147.126.16.0/20示例第三字节应为16–31，不是32–63；子网边界以计算及RFC4632为准。",
                  "做逐跳转发与TTL练习时读RFC1812 §5.3.1；做ICMP练习时读§4.3.2.7、§4.3.3.1、§5.2.7.3，区分差错抑制与实际反馈送达。",
                  "再对比RFC791 §2.3、RFC1191 §4、RFC8200 §§4.5、5及RFC8201 §§3、4，完成MTU练习；随后理解传输层分包与MSS。CS144 Checkpoint 6/IP Router 作为辅助扩展，不要求校内环境。"
                ]
              }
            }
          ]
        },
        {
          "key": "resource_patches",
          "patches": [
            {
              "resource_id": "res.ietf.rfc9293",
              "expected": {
                "recommendation": "在CS144主线之后按小节查阅协议定义；先看§2.2，再结合累计ACK实验看§3.4，做半关闭实验时看§3.6.1。不要求初学者通读规范。"
              },
              "replacement": {
                "recommendation": "TCP字节流主线：先读§2.2，再结合累计ACK实验阅读§3.4；做应用层分帧时读§3.7开头，做半关闭实验时读§3.6.1。可靠传输节点可选读相关定义作补充，不要求先学CS144或通读规范。"
              }
            }
          ]
        }
      ]
    },
    {
      "source": 7336517211,
      "review": 7337318548,
      "task": "R-007 v0.11 / R-004/R-006",
      "status": "candidate",
      "schema_version": "0.2.0",
      "baseline": {
        "main": "ba3bc376b7d1cfd47c69d1ee7fa66817ec702a26",
        "head": "75979fccbb83eddef691ffa9e6a7f42cac931ce2",
        "catalog": "fd1277a535cd7a21308759e47e60dba6fb726ea2"
      },
      "groups": [
        {
          "key": "node_patches",
          "patches": [
            {
              "node_id": "cs.digital-logic.gates",
              "expected": {
                "next_notes": [
                  "下一步：组合电路。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 MIT 6.004 Spring 2017 §4.1 注释讲义：https://ocw.mit.edu/courses/6-004-computation-structures-spring-2017/pages/c4/c4s1/；定位真值表、积之和、NAND 通用门及德摩根律；再完成四行 XOR 的 NAND-only 构造。",
                  "本练习采用理想布尔值，不涉及电路延迟。下一步：组合电路。"
                ]
              }
            },
            {
              "node_id": "cs.digital-logic.combinational",
              "expected": {
                "next_notes": [
                  "后续可学习 CPU 组合数据通路。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "读 MIT 6.004 §4.1：https://ocw.mit.edu/courses/6-004-computation-structures-spring-2017/pages/c4/c4s1/；定位二选一 MUX 与全加器真值表的 ROM 示例。先从输入和输出关系推导 sum 与 carry，再做八组输入实验；不要把 ROM 实现视为唯一实现。",
                  "用选择位检验两种输入路径；后续可学习 CPU 组合数据通路。"
                ]
              }
            },
            {
              "node_id": "cs.digital-logic.sequential",
              "expected": {
                "next_notes": [
                  "可并行学习时序约束与有限状态机。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "读 MIT 6.004 §5.1：https://ocw.mit.edu/courses/6-004-computation-structures-spring-2017/pages/c5/c5s1/；定位正沿触发 D register 的波形与保持行为。先逐事件预测 Q，再做现有实验；理想模型忽略实际传播延迟。",
                  "可并行学习时序约束与有限状态机。"
                ]
              }
            },
            {
              "node_id": "cs.digital-logic.timing",
              "expected": {
                "next_notes": [
                  "后续：时序 CPU；本练习非真实 STA。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "读 MIT 6.004 §5.1：https://ocw.mit.edu/courses/6-004-computation-structures-spring-2017/pages/c5/c5s1/；定位寄存器间路径的两条时序不等式。零偏斜时，setup slack = 周期 − 最大clk-to-Q − 最大路径延迟 − setup；hold slack = 最小clk-to-Q + 最小路径延迟 − hold。",
                  "先计算两个 slack，再解释延长周期不能修复本模型的同沿 hold；后续：时序 CPU。本练习非真实 STA。"
                ]
              }
            },
            {
              "node_id": "cs.digital-logic.fsm",
              "expected": {
                "next_notes": [
                  "后续：时序 CPU 控制器；未做真实 HDL 验证。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "读 MIT 6.004 §6.1：https://ocw.mit.edu/courses/6-004-computation-structures-spring-2017/pages/c6/c6s1/；定位状态图、状态表、状态编码、RESET 及未用编码返回初态的讨论。先完成合法转移表，再加入非法状态测试。",
                  "复位优先、非法编码恢复是本计数器约定，不是所有 FSM 的必然性质。后续：时序 CPU 控制器；未做真实 HDL 验证。"
                ]
              }
            },
            {
              "node_id": "cs.arch.isa",
              "expected": {
                "next_notes": [
                  "CS61C Chapter 4（目录定位）"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 CS61C RISC-V Arithmetic §§2–4：https://notes.cs61c.org/content/rv-intro/rv-arithmetic/；识别 rd/rs1/rs2、带符号立即数及 x0，再做寄存器跟踪。",
                  "精确语义参照 RV32I v2.1 §§1.1.1、1.1.4.1–1.1.4.2：https://docs.riscv.org/reference/isa/v20260120/unpriv/rv32.html；add/sub/addi 保留低32位，x0恒为零。本实验不要求手工编码。"
                ]
              }
            },
            {
              "node_id": "cs.arch.pipeline",
              "expected": {
                "next_notes": [
                  "CS61C 9.1/9.2；后续可学习控制冒险、分支预测；目前不建立未入库链接。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 CS61C Five-Stage Pipeline §2：https://notes.cs61c.org/content/pipeline/five-stage-pipeline/；画出 IF/ID/EX/MEM/WB 与级间寄存器。",
                  "再读 Data Hazards §§4–5.2：https://notes.cs61c.org/content/pipeline-hazards/data-hazards/；比较 ALU 转发和紧邻 load-use 的一拍停顿，做 EX/WB 跟踪。",
                  "读 Control Hazards §§2–3：https://notes.cs61c.org/content/pipeline-hazards/control-hazards/；本练习限定 MEM 末解析、预测不跳转，跳转时冲刷三条年轻指令；不是所有处理器的固定代价。后续可学习动态分支预测。"
                ]
              }
            },
            {
              "node_id": "cs.arch.cache",
              "expected": {
                "next_notes": [
                  "CS61C 10.2；后续可学习组相联、写策略与缓存优化，当前不建立未入库链接。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 CS61C Direct Mapped Cache §§2–4：https://notes.cs61c.org/content/caches-ii/direct-mapped/；分清字节地址、块号、tag/index/offset 和有效位；每个索引只有一个候选行。",
                  "再做冷缓存读轨迹，逐次更新行状态。原练习不含写回或组相联；后续可学习写策略与缓存优化。"
                ]
              }
            }
          ]
        }
      ]
    },
    {
      "source": 7337864425,
      "review": 7338528908,
      "task": "R-007 v0.12 / R-009",
      "status": "candidate",
      "schema_version": "0.2.0",
      "baseline": {
        "main": "ba3bc376b7d1cfd47c69d1ee7fa66817ec702a26",
        "head": "75979fccbb83eddef691ffa9e6a7f42cac931ce2",
        "catalog": "fd1277a535cd7a21308759e47e60dba6fb726ea2"
      },
      "groups": [
        {
          "key": "node_patches",
          "patches": [
            {
              "node_id": "cs.os.address-space",
              "expected": {
                "next_notes": [
                  "OSTEP Chapters 13–15（目录定位）"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 OSTEP 第13章 Fig13.3（https://pages.cs.wisc.edu/~remzi/OSTEP/vm-intro.pdf），区分进程看到的地址与物理内存。再读第15章 §§15.1、15.3–15.4（https://pages.cs.wisc.edu/~remzi/OSTEP/vm-mechanism.pdf），重点是连续内存假设、base/bounds 和越界异常。",
                  "先检查 0≤虚拟字节地址<长度，再计算物理基址+虚拟地址；分别跟踪两个进程。下一步：分页与页表，不把本模型当作现代页表机制。"
                ]
              }
            },
            {
              "node_id": "cs.os.paging",
              "expected": {
                "next_notes": [
                  "OSTEP Chapters 18–20；§18.1 页表地址转换",
                  "OSTEP 第19章 §19.1、§19.5、§19.6：TLB、ASID 与替换",
                  "OSTEP 第22章 §22.1–22.5，图22.2及 Belady 异常旁注；先区分页表与 TLB，再做有限物理页框替换实验。这里的缺页模型只处理有效页不驻留，不覆盖权限异常、写回或真实内核。",
                  "OSTEP 第21章 §21.2–21.5 Fig21.2/21.3 https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys.pdf，第22章 §22.9–22.10 https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf。先做页框置换，再加入数据与脏位；限定已有后备副本的同步模型。",
                  "OSTEP 第22章 §22.8 https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf；先比较FIFO/LRU，再跟踪Clock引用位。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 OSTEP 第18章 §18.1（https://pages.cs.wisc.edu/~remzi/OSTEP/vm-paging.pdf），拆分VPN与offset，先做驻留页的地址转换。",
                  "再读第19章 §§19.1、19.5、19.6（https://pages.cs.wisc.edu/~remzi/OSTEP/vm-tlbs.pdf），跟踪TLB命中、地址空间标识和替换；TLB未命中不等于缺页。",
                  "读第22章 §§22.1–22.5（https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf），比较FIFO/LRU、Fig22.2及Belady异常旁注，再做有限页框实验。",
                  "OSTEP 第21章 §21.2–21.5 Fig21.2/21.3 https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys.pdf，第22章 §22.9–22.10 https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf。先做页框置换，再加入数据与脏位；限定已有后备副本的同步模型。",
                  "OSTEP 第22章 §22.8 https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf；先比较FIFO/LRU，再跟踪Clock引用位。"
                ]
              }
            },
            {
              "node_id": "cs.os.files",
              "expected": {
                "next_notes": [
                  "OSTEP Chapters 36–42；§42.3 数据日志",
                  "OSTEP 第39章 §§39.4–39.6 https://pages.cs.wisc.edu/~remzi/OSTEP/file-intro.pdf；先阅读基本文件API，再比较独立open与dup，之后再做原子替换和日志实验。",
                  "OSTEP 第40章 §§40.2–40.4 https://pages.cs.wisc.edu/~remzi/OSTEP/file-implementation.pdf；先区分文件名与文件身份，再练习 inode 到数据块的寻址；随后理解元数据一致性和日志。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "OSTEP 第39章 §§39.4–39.6 https://pages.cs.wisc.edu/~remzi/OSTEP/file-intro.pdf；先阅读基本文件API，再比较独立open与dup，之后再做原子替换和日志实验。",
                  "OSTEP 第40章 §§40.2–40.4 https://pages.cs.wisc.edu/~remzi/OSTEP/file-implementation.pdf；先区分文件名与文件身份，再练习 inode 到数据块的寻址；随后理解元数据一致性和日志。",
                  "最后读 OSTEP 第42章 §§42.1、42.3（https://pages.cs.wisc.edu/~remzi/OSTEP/file-journaling.pdf），重点是印刷页11的提交及重放、页13的日志空间释放。先预测七个崩溃切点：日志完整后提交，提交后才更新原位置，全部更新完成后才清日志。未提交跳过，已提交但尚未完成写回则重放。",
                  "比较文件同步、目录同步与日志恢复的职责；本实验限定单事务、有序原子持久写，不推断真实设备掉电保证。"
                ]
              }
            },
            {
              "node_id": "cs.os.process",
              "expected": {
                "next_notes": [
                  "OSTEP 4.1、4.4–4.5；后续可结合地址空间与进程API",
                  "OSTEP 第5章 §5.3；Python 3.13 os.execve 官方 API https://docs.python.org/3.13/library/os.html#os.execve；先预测再运行独立子进程，勿在交互宿主直接调用 execve。",
                  "建议先完成分页节点的页表基础，再学习写时复制；MIT 6.1810 2024 COW lab https://pdos.csail.mit.edu/6.1810/2024/labs/cow.html；Linux fork(2) Notes。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 OSTEP 第4章 §§4.1、4.4–4.5（https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-intro.pdf），定位进程抽象和运行/就绪/阻塞状态；完成状态跟踪。再读第5章 §§5.1–5.3（https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-api.pdf），比较 fork、wait 与 exec 的不同职责。",
                  "OSTEP 第5章 §5.3；Python 3.13 os.execve 官方 API https://docs.python.org/3.13/library/os.html#os.execve；先预测再运行独立子进程，勿在交互宿主直接调用 execve。",
                  "建议先完成分页节点的页表基础，再学习写时复制；MIT 6.1810 2024 COW lab https://pdos.csail.mit.edu/6.1810/2024/labs/cow.html；Linux fork(2) Notes。"
                ]
              }
            },
            {
              "node_id": "cs.os.scheduling",
              "expected": {
                "next_notes": [
                  "OSTEP 7.2、7.3、7.6、7.7；后续学习 SJF/STCF、MLFQ 和真实调度",
                  "OSTEP 第8章 §8.1、§8.3–8.5，图8.5及累计配额规则；先掌握 FCFS/RR，再做两级反馈队列实验；优先级提升为阅读目标，不在本实验模型中。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 OSTEP 第7章 §§7.2、7.3、7.6、7.7（https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-sched.pdf），画FCFS与RR的运行区间，计算响应、周转及等待时间，再比较该负载中的取舍。",
                  "再读第8章 §§8.1、8.3–8.5（https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-sched-mlfq.pdf），重点看 Fig8.5 和累计配额规则；完成两级队列实验。优先级提升是阅读目标，不在本实验模型中。"
                ]
              }
            },
            {
              "node_id": "cs.os.concurrency",
              "expected": {
                "next_notes": [
                  "OSTEP 26、28.1–28.2；后续学习条件变量、死锁与真实线程API",
                  "Python 3.13 threading.Condition https://docs.python.org/3.13/library/threading.html#condition-objects；先学习 OSTEP 第30章与已有条件变量模型，再运行无数据通知与真实入队的实验。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 OSTEP 第26章（https://pages.cs.wisc.edu/~remzi/OSTEP/threads-intro.pdf）及第28章 §§28.1–28.2（https://pages.cs.wisc.edu/~remzi/OSTEP/threads-locks.pdf），枚举读改写交错，解释互斥保护范围。",
                  "读第30章 §§30.1–30.2（https://pages.cs.wisc.edu/~remzi/OSTEP/threads-cv.pdf），先跟踪条件变量模型，再用 Python 3.13 Condition https://docs.python.org/3.13/library/threading.html#condition-objects 完成真实线程实验；通知后在锁内重新检查共享谓词。",
                  "读第32章 §32.3（https://pages.cs.wisc.edu/~remzi/OSTEP/threads-bugs.pdf），解释循环等待并完成两把锁的顺序实验。"
                ]
              }
            }
          ]
        }
      ]
    },
    {
      "source": 7338919542,
      "review": 7341349280,
      "task": "R-007 v0.13 / R-004 / R-009",
      "status": "candidate",
      "schema_version": "0.2.0",
      "baseline": {
        "main": "ba3bc376b7d1cfd47c69d1ee7fa66817ec702a26",
        "head": "75979fccbb83eddef691ffa9e6a7f42cac931ce2",
        "catalog": "fd1277a535cd7a21308759e47e60dba6fb726ea2"
      },
      "groups": [
        {
          "key": "node_patches",
          "patches": [
            {
              "node_id": "cs.programming.control",
              "expected": {
                "next_notes": [
                  "CS50x Week 1 C；CS61C Chapter 2（背景）"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 CS50x 2026 Lecture 1 的 Conditionals、Types、Variables、Loops and meow.c：https://cs50.harvard.edu/x/notes/1/；先预测分支、循环初值、条件及更新，再手算偶数累加五组输入。",
                  "分别追踪 n=0 与 n=5；只要求非负小整数，不将 C 固定宽度整数视为无限精度。CS61C Chapter 2 可作背景。"
                ]
              }
            },
            {
              "node_id": "cs.programming.bits",
              "expected": {
                "next_notes": [
                  "CS61C Chapters 1–2；CS50x Week 1（背景）"
                ]
              },
              "replacement": {
                "next_notes": [
                  "读 CS61C C Bitwise Operations §§2–5：https://notes.cs61c.org/content/c-odds-and-ends/；区分按位与逻辑运算，使用 OR 置位、AND 保留/清位、XOR 翻转。",
                  "固定8位模型中仅清除 bit k 应与 (0xFF XOR (1<<k)) 做 AND；左移后取低8位，逻辑右移补零。注意讲义 §4 Example 1 的清除 A 掩码 0001 会清除其他位，保留其他位应为 0111；不要照抄该示例。C 整数提升及有符号移位另行学习。"
                ]
              }
            },
            {
              "node_id": "cs.programming.functions",
              "expected": {
                "next_notes": [
                  "Python教程4.8；先预测再执行，再改变收费规则检验迁移。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "读 Python 3.13 教程 §4.8：https://docs.python.org/3.13/tutorial/controlflow.html#defining-functions；关注参数、局部符号表与 return，区分输出与返回。",
                  "先预测四组费用及连续调用，再执行；改变收费规则检验迁移。没有显式返回值的 Python 函数返回 None。"
                ]
              }
            },
            {
              "node_id": "cs.programming.collections",
              "expected": {
                "next_notes": [
                  "读Python教程5.1、5.4、5.5；进一步学习容器实现时再讨论复杂度，不把集合查找描述为无条件常数时间。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "读 Python 3.13 教程 §§5.1、5.4、5.5：https://docs.python.org/3.13/tutorial/datastructures.html；关注 list.append、set 成员测试与 dict.get。",
                  "先手算保序去重和频次统计，再执行空输入及重复值；不要依赖集合迭代顺序，不把成员测试描述为无条件常数时间。"
                ]
              }
            },
            {
              "node_id": "cs.programming.recursion",
              "expected": {
                "next_notes": [
                  "先画调用轨迹再运行。后续可迁移到树遍历、分治与回溯；这些不是本节点的硬性先修。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 CS50x 2026 Lecture 3 的 Recursion：https://cs50.harvard.edu/x/notes/3/#recursion；定位终止条件及问题缩小。",
                  "再读 Composing Programs §1.7.1：https://composingprograms.com/pages/17-recursive-functions.html；画出进入、局部参数和返回传播，再运行小整数求和并与迭代比较。后续可迁移到树遍历、分治与回溯；不是本节点硬性先修。"
                ]
              }
            },
            {
              "node_id": "cs.programming.complexity",
              "expected": {
                "next_notes": [
                  "MIT Recitation 1第2–3页；后续搜索、排序和数据结构分析可复用这一计数方法。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "读 MIT 6.006 Spring 2020 Recitation 1 印刷页2 Efficiency 与页3 Asymptotic Notation：https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/c6d8f06c6f11e3342633dec85498f551_MIT6_006S20_r01.pdf；区分上界 O、下界 Ω、紧界 Θ。",
                  "先确定计数操作，再比较 n=1,2,4,8 的增长；正整数反复整除2至0的次数为 floor(log2 n)+1。最好/最坏是输入情形，与上下界概念不同；本练习不计大整数成本。"
                ]
              }
            }
          ]
        },
        {
          "key": "conditional_followup_patches",
          "patches": [
            {
              "node_id": "cs.os.paging",
              "depends_on": "R-007 v0.12 #7337864425",
              "expected": {
                "next_notes": [
                  "先读 OSTEP 第18章 §18.1（https://pages.cs.wisc.edu/~remzi/OSTEP/vm-paging.pdf），拆分VPN与offset，先做驻留页的地址转换。",
                  "再读第19章 §§19.1、19.5、19.6（https://pages.cs.wisc.edu/~remzi/OSTEP/vm-tlbs.pdf），跟踪TLB命中、地址空间标识和替换；TLB未命中不等于缺页。",
                  "读第22章 §§22.1–22.5（https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf），比较FIFO/LRU、Fig22.2及Belady异常旁注，再做有限页框实验。",
                  "OSTEP 第21章 §21.2–21.5 Fig21.2/21.3 https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys.pdf，第22章 §22.9–22.10 https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf。先做页框置换，再加入数据与脏位；限定已有后备副本的同步模型。",
                  "OSTEP 第22章 §22.8 https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf；先比较FIFO/LRU，再跟踪Clock引用位。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 OSTEP 第18章 §18.1（https://pages.cs.wisc.edu/~remzi/OSTEP/vm-paging.pdf），拆分VPN与offset，先做驻留页的地址转换。",
                  "再读第19章 §§19.1、19.5、19.6（https://pages.cs.wisc.edu/~remzi/OSTEP/vm-tlbs.pdf），跟踪TLB命中、地址空间标识和替换；TLB未命中不等于缺页。",
                  "读第22章 §§22.1–22.5（https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf），比较FIFO/LRU、Fig22.2及Belady异常旁注，再做有限页框实验。 本实验的缺页置换仅指合法、访问权限允许但不驻留的页；非法地址及权限异常不是本模型中的置换请求。参照第18章 §18.3 印刷页6–7。",
                  "OSTEP 第21章 §21.2–21.5 Fig21.2/21.3 https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys.pdf，第22章 §22.9–22.10 https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf。先做页框置换，再加入数据与脏位；限定已有后备副本的同步模型。",
                  "OSTEP 第22章 §22.8 https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf；先比较FIFO/LRU，再跟踪Clock引用位。"
                ]
              }
            }
          ]
        }
      ]
    },
    {
      "source": 7340311588,
      "review": 7341349280,
      "task": "R-007 v0.13.1 / V-085-01",
      "status": "candidate",
      "schema_version": "0.2.0",
      "baseline": {
        "main": "ba3bc376b7d1cfd47c69d1ee7fa66817ec702a26",
        "head": "75979fccbb83eddef691ffa9e6a7f42cac931ce2",
        "catalog": "fd1277a535cd7a21308759e47e60dba6fb726ea2"
      },
      "groups": [
        {
          "key": "node_patches",
          "patches": [
            {
              "node_id": "cs.programming.bits",
              "expected": {
                "next_notes": [
                  "读 CS61C C Bitwise Operations §§2–5：https://notes.cs61c.org/content/c-odds-and-ends/；区分按位与逻辑运算，使用 OR 置位、AND 保留/清位、XOR 翻转。",
                  "固定8位模型中仅清除 bit k 应与 (0xFF XOR (1<<k)) 做 AND；左移后取低8位，逻辑右移补零。注意讲义 §4 Example 1 的清除 A 掩码 0001 会清除其他位，保留其他位应为 0111；不要照抄该示例。C 整数提升及有符号移位另行学习。"
                ]
              },
              "replacement": {
                "next_notes": [
                  "读 CS61C C Bitwise Operations §§2–5：https://notes.cs61c.org/content/c-odds-and-ends/；区分按位与逻辑运算，使用 OR 置位、AND 保留/清位、XOR 翻转。",
                  "固定8位无符号位模式中，仅清除 bit k（0≤k≤7）应与 (0xFF XOR (1<<k)) 做 AND；左移后取低8位，逻辑右移补零（移位量0–7）。讲义 §4 Example 1 的四位模式 ABCD：AND 0001 清除 A、B、C 且保留 D；如果只清除 A，则使用 AND 0111。此处是固定宽度教学模型，不代表 C 表达式的实际计算宽度；C 整数提升及有符号移位另行学习。"
                ]
              }
            }
          ]
        }
      ]
    },
    {
      "source": 7343443792,
      "review": 7344195280,
      "task": "R-007 v0.15 / R-004 / R-006",
      "status": "candidate",
      "schema_version": "0.2.0",
      "baseline": {
        "main": "ba3bc376b7d1cfd47c69d1ee7fa66817ec702a26",
        "head": "75979fccbb83eddef691ffa9e6a7f42cac931ce2",
        "catalog": "fd1277a535cd7a21308759e47e60dba6fb726ea2"
      },
      "groups": [
        {
          "key": "node_patches",
          "patches": [
            {
              "node_id": "cs.digital-logic.representation",
              "expected": {
                "next_notes": [
                  "CS61C Chapter 1；MIT 6.004 Unit 2（背景）"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 CS61C 1.2 §5.3 https://notes.cs61c.org/content/number-rep/binary-decimal-hex/ ，练习每4位与一位十六进制之间的转换；再读 1.3 §3、§7.1–7.3 https://notes.cs61c.org/content/number-rep/integer-representations/ ，区分无符号数与补码的权值。",
                  "先按模256取得低8位，再分别解释为无符号值和补码值；127与128对应不同符号区间。截断是本练习的定宽模型，不意味着 C 有符号溢出具有回绕语义。MIT 6.004 Unit 2作为背景。"
                ]
              }
            },
            {
              "node_id": "cs.arch.encoding",
              "expected": {
                "next_notes": [
                  "CS61C Chapter 5；I-type §2–4"
                ]
              },
              "replacement": {
                "next_notes": [
                  "阅读 CS61C I-Type §§2–4 https://notes.cs61c.org/content/rv-isa-formats-i/i-type/ ，先画32位字段，再手算 ADDI 编码和解码。",
                  "结合 RV32I 2.1 §1.4.1 https://docs.riscv.org/reference/isa/v20240411/unpriv/rv32.html ，区别12位立即数字段与执行时32位符号扩展；仅ADDI（opcode 0x13、funct3=0），不要把普通有符号立即数范围套用到所有I型指令。"
                ]
              }
            },
            {
              "node_id": "cs.arch.datapath",
              "expected": {
                "next_notes": [
                  "CS61C Datapath §2–3；R-type §2–4"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 CS61C Datapath Introduction §§2–3 https://notes.cs61c.org/content/datapath/ ，区分数据通路、控制和状态；再读 R-Type §§2–4、6 https://notes.cs61c.org/content/datapath/r-type/ ，跟踪两路寄存器输入及ALU控制选择。",
                  "先预测ADD/SUB的低32位输出，再运行ALU练习；组合计算不会自行写回寄存器。课程项目的ALUSel编码是实现约定，不是RISC-V ISA规定。"
                ]
              }
            },
            {
              "node_id": "cs.arch.single-cycle",
              "expected": {
                "next_notes": [
                  "CS61C Datapath §2–3；R-type §2–4"
                ]
              },
              "replacement": {
                "next_notes": [
                  "先读 CS61C Datapath Introduction §§3–4 https://notes.cs61c.org/content/datapath/ ，再读 State Elements §§1.1–1.2 https://notes.cs61c.org/content/datapath/elements/ 与 R-Type §§3–4 https://notes.cs61c.org/content/datapath/r-type/ ，跟踪沿前旧状态、组合值、有效沿更新和写回使能。",
                  "本实验只执行已解码、顺序的RV32I ADD/SUB；PC每条加4，x0始终为0，写x0不改变它。先手算四条指令再运行edge段；不模拟取指、异常、门延迟或完整处理器。下一步：五级流水线。"
                ]
              }
            }
          ]
        }
      ]
    }
  ],
  "unmatched": [
    [
      "cs.digital-logic.gates",
      "https://ocw.mit.edu/courses/6-004-computation-structures-spring-2017/pages/c4/c4s1/"
    ],
    [
      "cs.digital-logic.combinational",
      "https://ocw.mit.edu/courses/6-004-computation-structures-spring-2017/pages/c4/c4s1/"
    ],
    [
      "cs.digital-logic.sequential",
      "https://ocw.mit.edu/courses/6-004-computation-structures-spring-2017/pages/c5/c5s1/"
    ],
    [
      "cs.digital-logic.timing",
      "https://ocw.mit.edu/courses/6-004-computation-structures-spring-2017/pages/c5/c5s1/"
    ],
    [
      "cs.digital-logic.fsm",
      "https://ocw.mit.edu/courses/6-004-computation-structures-spring-2017/pages/c6/c6s1/"
    ],
    [
      "cs.net.reliability",
      "https://intronetworks.cs.luc.edu/current2/ComputerNetworks/slidingwindows.html"
    ],
    [
      "cs.net.congestion",
      "https://www.rfc-editor.org/rfc/rfc5681.html"
    ],
    [
      "cs.net.forwarding",
      "https://intronetworks.cs.luc.edu/current2/ComputerNetworks/ipv4.html"
    ],
    [
      "cs.arch.isa",
      "https://docs.riscv.org/reference/isa/v20260120/unpriv/rv32.html"
    ],
    [
      "cs.arch.encoding",
      "https://docs.riscv.org/reference/isa/v20240411/unpriv/rv32.html"
    ],
    [
      "cs.os.address-space",
      "https://pages.cs.wisc.edu/~remzi/OSTEP/vm-mechanism.pdf"
    ],
    [
      "cs.arch.single-cycle",
      "https://notes.cs61c.org/content/datapath/elements/"
    ],
    [
      "cs.programming.recursion",
      "https://cs50.harvard.edu/x/notes/3/#recursion"
    ]
  ]
};
const raw=readFileSync(new URL('../learn/computer-science/studio/catalog.json',import.meta.url));
if(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex')!==fixture.baseline.catalog)throw Error('frozen blob mismatch');
console.log(JSON.stringify(verify(JSON.parse(raw),fixture),null,2));

from itertools import product

# Ideal edge-triggered model: each event gives (clock, data).
def dff(events, q=0, prev_clk=0):
    trace=[]
    for clk,d in events:
        if prev_clk == 0 and clk == 1:
            q=d
        trace.append(q)
        prev_clk=clk
    return trace

assert dff([(0,1),(1,1),(1,0),(0,0),(1,0),(0,1),(1,1)]) == [0,1,1,1,0,0,1]
assert dff([(0,0),(0,1),(0,0)],q=1) == [1,1,1]
assert dff([(1,0),(0,1),(1,1)],q=1,prev_clk=1) == [1,1,1]
assert dff([]) == []
print('DFF: 4 traces PASS')

# Integer ps, single register-to-register path, zero skew/jitter.
def slacks(period, cq_max, path_max, setup, cq_min, path_min, hold):
    return period-cq_max-path_max-setup, cq_min+path_min-hold

cases=[((6000,1000,4000,1000,200,300,500),(0,0)),
       ((5000,1000,4000,1000,200,300,500),(-1000,0)),
       ((7000,1000,4000,1000,200,100,500),(1000,-200)),
       ((9000,1000,4000,1000,200,100,500),(3000,-200)),
       ((5000,1000,4000,1000,200,100,500),(-1000,-200))]
for args,expected in cases:
    assert slacks(*args)==expected
print('setup/hold: 5 cases PASS')

# Deliberate recovery policy for a 2-bit encoding of mod-3.
def step(q,enable,reset):
    if reset or q==3:
        return 0
    return (q+1)%3 if enable else q

expected={(0,0):[0,1,2,0],(1,0):[1,2,0,0],(0,1):[0,0,0,0],(1,1):[0,0,0,0]}
for q,e,r in product(range(4),range(2),range(2)):
    assert step(q,e,r)==expected[e,r][q]
q=3; trace=[]
for e,r in [(0,0),(1,0),(1,0),(1,0)]:
    q=step(q,e,r); trace.append(q)
assert trace==[0,1,2,0]
print('FSM recovery: 16 transitions + 1 trace PASS')

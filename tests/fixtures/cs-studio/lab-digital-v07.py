from itertools import product

def adder(a,b,c):
    return a^b^c, (a&b)|((a^b)&c)

def step(q,enable,reset):
    return 0 if reset else (q+1)%3 if enable else q

for a,b,c in product(range(2),repeat=3):
    s,k=adder(a,b,c)
    assert s+2*k==a+b+c
print('adder: 8 PASS')
for q,e,r in product(range(3),range(2),range(2)):
    expected=0 if r else ([1,2,0][q] if e else q)
    assert step(q,e,r)==expected
print('mod3 FSM: 12 PASS')

# Original teaching models; no real disk or MMU simulation.
def encode(rd, rs1, imm):
    if not (0 <= rd < 32 and 0 <= rs1 < 32 and -2048 <= imm <= 2047):
        raise ValueError('field out of range')
    return ((imm & 0xfff) << 20) | (rs1 << 15) | (rd << 7) | 0x13

def decode(word):
    if not (0 <= word < 2**32) or word & 0x707f != 0x13:
        raise ValueError('not ADDI')
    imm = word >> 20
    return (word >> 7 & 31, word >> 15 & 31, imm - 4096 if imm >= 2048 else imm)

for args, expected in [((1,0,1),0x00100093),((31,31,-1),0xffff8f93),((0,0,-2048),0x80000013),((2,3,2047),0x7ff18113)]:
    assert encode(*args) == expected
    assert decode(expected) == args
for args in [(32,0,0),(0,-1,0),(0,0,-2049),(0,0,2048)]:
    try: encode(*args)
    except ValueError: pass
    else: raise AssertionError(args)
print('ADDI: 12 checks PASS')

# One process, 4 KiB pages, resident mappings only; no permissions or TLB.
def translate(va, table):
    vpn, offset = divmod(va,4096)
    if vpn not in table:
        return None
    return table[vpn]*4096 + offset

for va, expected in [(0,12288),(4095,16383),(4096,28672),(4097,28673),(8191,32767),(8192,None)]:
    assert translate(va,{0:3,1:7}) == expected
assert translate(4097,{1:2}) == 8193
print('Paging: 7 checks PASS')

# One committed redo transaction, atomic ordered persistent writes.
# Home state (allocated, referenced); both fields must agree.
def recover(cut):
    home = {'allocated':0,'referenced':0}
    log = {}
    committed = False
    actions = ['log_alloc','log_ref','commit','home_alloc','home_ref','clear']
    for step in actions[:cut]:
        if step == 'log_alloc': log['allocated'] = 1
        elif step == 'log_ref': log['referenced'] = 1
        elif step == 'commit': committed = True
        elif step == 'home_alloc': home['allocated'] = log['allocated']
        elif step == 'home_ref': home['referenced'] = log['referenced']
        elif step == 'clear': log.clear(); committed = False
    if committed:
        home.update(log)
    return home['allocated'], home['referenced']

for cut in range(7):
    assert recover(cut) == ((0,0) if cut < 3 else (1,1))
print('Redo journal: 7 crash cut checks PASS')

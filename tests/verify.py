from zipfile import ZipFile
import json
with ZipFile("IslandReward.zip") as z:
    assert z.testzip() is None and len(z.namelist())==6
    items=json.loads(z.read("IslandReward/IslandReward.prefab"))
    frames=set()
    for p in z.namelist():
        if p.endswith(".png"):
            m=json.loads(z.read(p+".meta"))
            sub=next(iter(m["subMetas"].values()))
            assert sub["rawTextureUuid"]==m["uuid"]
            frames.add(sub["uuid"])
    def check(obj):
        if isinstance(obj,dict):
            if "__id__" in obj: assert 0<=obj["__id__"]<len(items)
            for v in obj.values(): check(v)
        elif isinstance(obj,list):
            for v in obj: check(v)
    check(items)
    assert {x["_spriteFrame"]["__uuid__"] for x in items if x["__type__"]=="cc.Sprite"}==frames
    assert len(frames)==2
    assert next(x for x in items if x.get("_name")=="Claim")["_trs"]["array"][:2]==[0,-188]
    assert next(x for x in items if x.get("_name")=="Label")["_trs"]["array"][:2]==[0,0]
    print("ZIP CRC, texture UUIDs, object references and nested coordinates passed")

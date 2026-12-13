"""Figma 화면 캡처(보기 전용으로 확대해 저장한 이미지)에서 게시물 사진만 잘라 img/ 에 저장."""
import sys, os
from PIL import Image
SRC = sys.argv[1]; OUT = sys.argv[2]
X = {"L": (57, 431), "M": (541, 915), "R": (1025, 1398)}
Y = (156, 652)
MAP = {
 # 세트 1
 "s1_yeonnam":"pqqxnn M","s1_mangwon":"ri26tr L","s1_diary":"ri26tr M","s1_brunch":"7q30w4 L",
 "s1_night":"7q30w4 M","s1_haul":"00z89n L","s1_mungu":"00z89n M","s1_pumpkin":"u5tx2s L",
 "s1_pasta":"u5tx2s M","s1_eggsand":"zptdyl L","s1_noodle":"zptdyl M","s1_mushroom":"3st33z L",
 "s1_corn":"3st33z M","s1_broccoli":"n1hvgo L","s1_sinchondate":"n1hvgo M","s1_exhibit":"bw52aj L",
 "s1_cafemoment":"bw52aj M","s1_easybake":"654r9z L","s1_campus":"654r9z M","s1_artweekend":"rp0afe L",
 "s1_nina":"rp0afe M","s1_design":"6r02mu L","s1_cafe13":"6r02mu M","s1_vintage":"8lzy2y L",
 "s1_ssgwalk":"8lzy2y M","s1_mediaart":"l3yppu L","s1_dessert":"l3yppu M","s1_diet":"426drr L",
 "s1_matjip":"426drr M","s1_sinchoneats":"ge7l1m L","s1_letter":"ge7l1m M","s1_wedding":"6ymk8f L",
 "s1_runseoul":"6ymk8f M","s1_seoulwalk":"rnxtjj L","s1_house":"rnxtjj M",
 # 세트 2
 "s2_dailycore":"sbvgu7 M","s2_ringfit":"tucry1 L","s2_pilates":"tucry1 M","s2_jejustay":"903t1j L",
 "s2_ustwo":"903t1j M","s2_corelab":"cirkv4 L","s2_ringmat":"cirkv4 M","s2_gangneung":"ithx52 L",
 "s2_tripnote":"ithx52 M","s2_jejutip":"70q7mj L","s2_busan":"70q7mj M","s2_sokcho":"9c5gxr L",
 "s2_yangyang":"9c5gxr M","s2_yeosu":"v8rnae L","s2_cafemoment":"v8rnae M","s2_cafehopper":"ugm428 L",
 "s2_sinchondate":"ugm428 M","s2_jinmimi":"ugm428 R",
}
files = {f.rsplit("-",1)[1][:-4]: f for f in os.listdir(SRC) if f.endswith(".jpg") and "-" in f}
for name, spec in MAP.items():
    suf, pos = spec.split()
    im = Image.open(os.path.join(SRC, files[suf])).convert("RGB")
    x0, x1 = X[pos]
    crop = im.crop((x0+2, Y[0]+2, x1-2, Y[1]-2)).resize((360, 480), Image.LANCZOS)
    crop.save(os.path.join(OUT, name + ".jpg"), quality=82)
print(len(MAP), "images")

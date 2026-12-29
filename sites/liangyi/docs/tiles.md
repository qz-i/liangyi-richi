# 两仪立直的牌

一副牌有 136 张。万、筒、索各九种，字牌七种。三门的五各有一张赤牌，共有 37 种正面。牌桌、规则书和印刷牌例共用 [tiles.js](../dist/ui/tiles.js) 的矢量图。

## 绘制依据

以用户提供的老麻将实拍为造型参考，另参照维基共享资源的[麻将牌照片](https://commons.wikimedia.org/wiki/File:Japanese_Mahjong_Tiles_1.jpg)和 FluffyStuff 的 [riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles/tree/26e127ba2117f45cdce5ea0225748cc0cfad3169/Regular)。后者根据 [CC0 1.0 声明](https://github.com/FluffyStuff/riichi-mahjong-tiles/blob/26e127ba2117f45cdce5ea0225748cc0cfad3169/LICENSE.md)发布。照片仅供比对。

[万子和字牌](../dist/ui/art-brush.js)、[筒子](../dist/ui/art-dots.js)及[索子](../dist/ui/art-bamboo.js)分别用 SVG 描绘。实牌编号 0 至 135 除以四后取整得到牌种编号，赤五万、赤五筒、赤五索对应 16、52、88。牌背不含隐藏牌种信息。

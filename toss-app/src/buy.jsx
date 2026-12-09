import React,{useEffect,useRef} from 'react';
import {LandData} from './generated/land-data.js';
import {approx} from './generated/area.js';
import {naverLink} from './generated/naver.js';
import latest from './generated/date.js';
import {mountBuy} from './buy-ui.js';
import './buy-ui.css';
export function BuyPage({personal,entry}){const root=useRef(null),current=useRef(personal);current.current=personal;useEffect(()=>mountBuy(root.current,{ld:LandData,approx,fallback:latest,naver:naverLink,getFavorites:()=>current.current.data.favorites,toggleFavorite:a=>current.current.toggleFavorite(a),initialMode:entry?.mode,initialApartment:entry?.a}),[entry]);return <section className="personal-box" aria-label="매수 분석"><div ref={root}/>{personal.error&&<p role="status">{personal.error}</p>}</section>;}

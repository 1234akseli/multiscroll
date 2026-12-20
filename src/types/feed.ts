export interface CommentItem {
  id: string;
  author: {
    name: string;
    username: string;
    avatar: string;
  };
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'gif';
  timestamp: string;
  likes: number;
  userLiked?: boolean;
  replyToId?: string;
  replyToUsername?: string;
}

export interface SlideTextRun {
  text: string;
  color?: string;
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontFamily?: string;
}

export interface SlideTextParagraph {
  align?: 'left' | 'center' | 'right' | 'justify';
  bullet?: string;
  level?: number;
  runs: SlideTextRun[];
}

export interface SlideCanvasElement {
  id: string;
  kind: 'shape' | 'image' | 'table';
  x: number;
  y: number;
  w: number;
  h: number;
  rotDeg?: number;
  shapeType?: 'rect' | 'roundRect' | 'ellipse' | 'line' | 'textBox';
  fillColor?: string;
  fillOpacity?: number;
  gradientCss?: string;
  borderColor?: string;
  borderWidthPt?: number;
  borderRadiusPt?: number;
  paragraphs?: SlideTextParagraph[];
  verticalAlign?: 'top' | 'middle' | 'bottom';
  imageUrl?: string;
  imageAlt?: string;
  tableRows?: Array<
    Array<{
      text: string;
      fillColor?: string;
      textColor?: string;
      bold?: boolean;
      align?: 'left' | 'center' | 'right';
    }>
  >;
}

export interface SlideCanvasData {
  widthPt: number;
  heightPt: number;
  backgroundColor?: string;
  backgroundGradient?: string;
  backgroundImageUrl?: string;
  renderedImageUrl?: string;
  sourceFormat?: string;
  elements: SlideCanvasElement[];
}

export interface SlideSectionItem {
  id: string;
  heading: string;
  body: string;
  imageUrl?: string;
  imageCaption?: string;
}

export interface SlideItem {
  id: string;
  slideNumber: number;
  title: string;
  subtitle?: string;
  bodyText?: string;
  bulletPoints?: string[];
  sections?: SlideSectionItem[];
  imageUrl?: string;
  imageCaption?: string;
  speakerNotes?: string;
  themeColor?: string;
  canvas?: SlideCanvasData;
}

export interface PresentationMeta {
  deckTitle: string;
  authorName: string;
  slidesCount: number;
  slides: SlideItem[];
  topic: string;
  currentSlideIndex?: number;
  sourceFileName?: string;
  sourceFormat?: string;
  isAuthenticImport?: boolean;
}

export interface StoryItem {
  id: string;
  author: {
    authorUid?: string;
    name: string;
    username: string;
    avatar: string;
    signature?: string;
    signatureStyle?: string;
    signatureAccent?: string;
  };
  mediaType: 'photo' | 'video' | 'text' | 'filter_3d';
  mediaUrl: string;
  caption?: string;
  textGradient?: string;
  threeDFilterConfig?: any;
  viewsCount: number;
  createdAt: string;
  expiresAt: string;
}

export type SoundTrackType =
  | 'cyberpunk'
  | 'cinematic'
  | 'chiptune'
  | 'noir'
  | 'ambient'
  | 'synth'
  | 'disco'
  | 'lofi'
  | 'trap'
  | 'afrobeat'
  | 'phonk'
  | 'jazz'
  | 'orchestral'
  | 'electro';

export interface MediaItem {
  id: string;
  type: 'video' | 'photo' | 'audio_track' | 'presentation' | 'playable_game' | 'playable_app' | 'text_post' | 'gif';
  category: 'videos' | 'images' | 'games' | 'apps' | 'films' | 'camera' | 'music' | 'powerpoint' | 'gifs';
  title: string;
  caption: string;
  tags: string[];
  visibility?: 'public' | 'private' | 'friends' | 'subscribers';
  textContent?: string;
  textGradient?: string;
  textVibe?: string;
  algorithmAffinity?: number;
  algorithmReason?: string;
  author: {
    authorId?: string;
    authorUid?: string;
    name: string;
    username: string;
    avatar: string;
    bannerUrl?: string;
    verified?: boolean;
    followers?: string;
    followersCount?: number;
    isFollowed?: boolean;
    bio?: string;
    gender?: 'male' | 'female' | 'unspecified';
    handleLocked?: boolean;
    signature?: string;
    signatureStyle?: 'minimal' | 'neon_amber' | 'editorial' | 'studio_pro' | string;
    signatureAccent?: string;
  };
  mediaUrl: string;
  imageUrls?: string[];
  posterUrl?: string;
  duration?: number;
  audioUrl?: string;
  isUserUploaded?: boolean;
  views?: number;
  viewsCount?: number;
  cohortTested?: boolean;
  engagementTier?: 'cold_testing' | 'stalled_low_interest' | 'viral_boosted' | 'evergreen';
  gameType?: 'cyber_runner' | 'flappy_cosmic' | 'space_shooter' | 'retro_pong' | 'graviton_runner' | 'ninja_slash' | 'custom_procedural';
  aiCreator?: 'midjourney' | 'deepseek' | 'canva' | 'claude' | 'chatgpt' | 'grok' | 'copilot' | 'perplexi' | 'syndicate_6_ai';
  filmDurationMinutes?: number;
  filmDirector?: string;
  filmYear?: string;
  filmSynopsis?: string;
  customGameConfig?: any;
  customAppConfig?: any;
  studioQuotaConsumed?: boolean;
  gameOrFilmMeta?: {
    gameName?: string;
    filmTitle?: string;
    year?: string;
    genre?: string;
    developerOrDirector?: string;
    rating?: string;
    platformOrFormat?: string;
    triviaOrQuote?: string;
  };
  musicAlbumMeta?: {
    albumName?: string;
    artist?: string;
    year?: string;
    genre?: string;
    trackNumber?: number;
    coverUrl?: string;
    vinylColor?: string;
  };
  presentationMeta?: PresentationMeta;
  gifMeta?: {
    fps?: number;
    source?: string;
    loop?: boolean;
  };
  audio: {
    id: string;
    title: string;
    artist: string;
    soundType: SoundTrackType;
  };
  likes: number;
  meedlikes?: number;
  dislikes?: number;
  commentsCount: number;
  bookmarksCount: number;
  sharesCount: number;
  repostsCount?: number;
  userLiked?: boolean;
  userMeedliked?: boolean;
  userDisliked?: boolean;
  userBookmarked?: boolean;
  userReposted?: boolean;
  comments: CommentItem[];
  createdAt: string;
  updatedAt?: string;
  filterApplied?: string;
  customFilterConfig?: any;
  allowComments?: boolean;
  allowRemix?: boolean;
  remixedFrom?: {
    postId: string;
    title: string;
    authorUsername: string;
  };
  moderationStatus?: 'active' | 'quarantined';
  quarantineReason?: string;
  quarantinedAt?: string;
  tipTotalEur?: number;
  isLive?: boolean;
  liveMeta?: {
    broadcastMode: 'face' | 'screen' | 'image';
    viewers: number;
    liveImageUrl?: string;
    status: 'live' | 'ended';
    startedAt: string;
    messages?: Array<{ id: string; user: string; text: string; badge?: string; isAI?: boolean }>;
  };
}

export type FeedTab = 'foryou' | 'following' | 'videos' | 'images' | 'games' | 'apps' | 'films' | 'music' | 'powerpoint' | 'camera' | 'gifs' | 'favorites';

export interface CameraFilter {
  id: string;
  name: string;
  category: 'games' | 'films' | 'special';
  description: string;
  iconName: string;
  cssClass?: string;
  overlayType?: 'hud_cyber' | 'hud_wanted' | 'hud_minecraft' | 'noir_grain' | 'vhs_glitch' | 'cinema_portra' | 'matrix_code' | 'golden_dune' | 'gameboy_pixel';
  color: string;
}

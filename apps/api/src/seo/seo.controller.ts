import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SeoService } from './seo.service.js';

@ApiTags('seo')
@Controller('seo')
export class SeoController {
  constructor(private readonly seo: SeoService) {}

  @Get('sitemap-ids')
  @ApiOperation({ summary: 'sitemap.xml에 넣을 상세 페이지 ID와 lastmod' })
  sitemapIds() {
    return this.seo.sitemapIds();
  }
}

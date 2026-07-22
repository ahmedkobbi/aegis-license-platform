import { Module } from '@nestjs/common';
import { I18nModule, AcceptLanguageResolver, HeaderResolver } from 'nestjs-i18n';
import * as path from 'node:path';

/**
 * Backend i18n module — per master spec §6:
 *   "nestjs-i18n for API error messages, validation messages, and email
 *    templates by request locale (header/user-preference resolver)."
 *
 * Per §8.13: "Backend localization: nestjs-i18n for API error messages
 *   and validation messages — resolved from the same Accept-Language/
 *   user-preference chain as the frontend, sharing one message-key
 *   vocabulary with next-intl where practical."
 *
 * Five locales: en, fr, ar (RTL), ru, zh-Hans.
 */

@Module({
  imports: [
    I18nModule.forRoot({
      fallbackLanguage: 'en',
      loaderOptions: {
        path: path.join(__dirname, '../i18n/'),
        watch: process.env.NODE_ENV === 'development',
      },
      resolvers: [
        // 1. Check the user's stored locale preference (from the JWT).
        { use: HeaderResolver, options: ['x-user-locale'] },
        // 2. Fall back to Accept-Language header negotiation.
        AcceptLanguageResolver,
      ],
      typesOutputPath: path.join(__dirname, '../generated/i18n.generated.ts'),
    }),
  ],
  exports: [I18nModule],
})
export class AegisI18nModule {}

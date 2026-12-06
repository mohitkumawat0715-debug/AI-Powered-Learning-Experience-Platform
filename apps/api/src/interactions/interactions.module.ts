import { Global, Module } from '@nestjs/common';
import { InteractionsController } from './interactions.controller';
import { InteractionsProcessor } from './interactions.processor';
import { InteractionsService } from './interactions.service';

@Global()
@Module({
  controllers: [InteractionsController],
  providers: [InteractionsProcessor, InteractionsService],
  exports: [InteractionsService],
})
export class InteractionsModule {}
